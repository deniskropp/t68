import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import * as yaml from 'js-yaml';

import { Agent, Orchestrator, findAgentByRole } from './agent';
import { ExecutionContext, Session, LLM, MockLLM } from './core';
import { Plan, Task, File, Role, Prompt, Team, AgentOutput, Artifact } from './custom_types';
import { logger } from './log';
import { readFile } from './util';

// Define interfaces for configuration and agent specs
interface RuntimeConfig {
    logging_level?: string;
    // Add other configuration properties as needed
}

interface AgentSpec {
    name: string;
    role: string;
    goal: string;
    model?: string;
    system_prompt?: string; // Path to prompt file
    delegation?: boolean;
    team?: string[];
}

export class System {
    private rootDir: string;
    private defaultModel: string;
    public config: RuntimeConfig = {};
    public agents: Agent[] = [];
    public session: Session | null = null;
    public orchestrator: Orchestrator | null = null;

    constructor(rootDir: string, defaultModel: string = "MockLLM") {
        this.rootDir = rootDir;
        this.defaultModel = defaultModel;
        logger.info(`System initialization with rootDir: ${this.rootDir}`);
        // Initialize session here, it will be fully configured in setup()
        this.session = new Session(this.rootDir);
    }

    setup(orchestratorName?: string): void {
        logger.info("--- System Setup ---");
        console.log(`Using default model: ${this.defaultModel}`);

        // Load configuration
        this.config = this._loadConfig(path.join(this.rootDir, 'config', 'runtime.yaml'));
        
        // Load agent specifications and prompts
        const agentSpecs: AgentSpec[] = this._loadAgentTemplates(path.join(this.rootDir, 'agents'));
        const prompts: Map<string, string> = this._loadPrompts(path.join(this.rootDir, 'prompts'));

        // Instantiate agents
        const instantiatedAgents: Agent[] = [];
        const allAgentSpecsMap = new Map(agentSpecs.map(spec => [spec.name.toLowerCase(), spec]));

        agentSpecs.forEach(spec => {
            const agent = this._instantiateAgent(spec, prompts, allAgentSpecsMap);
            if (agent) {
                instantiatedAgents.push(agent);
            }
        });
        this.agents = instantiatedAgents;

        if (this.agents.length === 0) {
            throw new Error("No agents could be instantiated. System setup failed.");
        }

        // Find and set the orchestrator
        let orchestratorAgent: Agent | undefined;
        if (orchestratorName) {
            orchestratorAgent = this.agents.find(agent => agent.name.toLowerCase() === orchestratorName.toLowerCase());
        } else {
            orchestratorAgent = findAgentByRole(this.agents, 'Orchestrator');
        }

        if (!orchestratorAgent) {
            const errorMsg = orchestratorName ? `Orchestrator with name '${orchestratorName}' not found.` : "Orchestrator with role 'Orchestrator' not found.";
            throw new Error(`${errorMsg} System setup failed.`);
        }

        if (!(orchestratorAgent instanceof Orchestrator)) {
             // In JS/TS, checking instanceof is the way to check type
            throw new Error(`Agent '${orchestratorAgent.name}' is not a valid Orchestrator instance. System setup failed.`);
        }

        this.orchestrator = orchestratorAgent as Orchestrator;
        // Ensure session has the list of agents
        this.session!.agents = this.agents;
        
        logger.info("--- System Setup Complete ---");
    }

    async start(highLevelGoal: string, files: File[] = []): Promise<Plan> {
        logger.info("--- Starting Workflow ---");
        if (!this.orchestrator || !this.session) {
            throw new Error("System is not set up. Please call setup() before start().");
        }

        // Generate plan using the orchestrator
        const plan = await this.orchestrator.generatePlan(this.session, highLevelGoal, files);
        
        if (!plan) {
            throw new Error("Orchestration failed: Could not generate a valid plan.");
        }

        logger.debug(`Generated plan: ${JSON.stringify(plan, null, 2)}`);
        console.log(`\n\nInitial Plan: ${JSON.stringify(plan, null, 2)}\n\n\n`);

        this.session.addArtifact("initial_plan.json", JSON.stringify(plan, null, 2));

        return plan;
    }

    async run(plan: Plan, rounds: number = 1, files: File[] = []): Promise<void> {
        if (!this.orchestrator || !this.session) {
            throw new Error("System is not set up. Please call start() before run().");
        }

        logger.info("--- Starting Workflow Execution ---");

        const context = new ExecutionContext(this.session, plan);
        context.recordInitial("files", new Artifact({ task: 'initial', files: files }));

        for (context.roundNum = 1; context.roundNum <= rounds; context.roundNum++) {
            logger.info(`System is starting workflow round ${context.roundNum} for goal: '${plan.highLevelGoal}'`);
            
            const teamByName = this.orchestrator.team ? this.orchestrator.team : {};
            const allAgentsMap = new Map<string, Agent>(this.agents.map(agent => [agent.name, agent]));

            context.reset();

            while (context.stepIndex < plan.tasks.length) {
                const step = context.currentStep();
                let delegateAgent: Agent | undefined = teamByName[step.agent] || allAgentsMap.get(step.agent);

                if (!delegateAgent) {
                    logger.warn(`No agent found with name '${step.agent}'. Execution will continue with the Orchestrator as the fallback agent.`);
                    delegateAgent = this.orchestrator;
                }

                logger.info(`Agent '${delegateAgent.name}' is executing step ${context.stepIndex + 1}/${plan.tasks.length}: '${step.description}' (Role: ${step.role})`);

                const result = await delegateAgent.executeTask(context);
                if (result) {
                    context.recordArtifact(`${delegateAgent.name}_result.txt", result, true);
                    try {
                        // Attempt to parse the result as AgentOutput for prompt updates
                        const agentOutput = AgentOutput.parse(JSON.parse(result)); // Use parse for validation
                        if (agentOutput.team && agentOutput.team.prompts) {
                            logger.info(`Agent ${delegateAgent.name} provided new prompts.`);
                            for (const promptData of agentOutput.team.prompts) {
                                this._updateAgentPrompt(this.session!, promptData.agent, promptData.systemPrompt);
                            }
                        }
                    } catch (e) {
                        // If parsing fails, it might be plain text output or an error message
                        logger.warn(`Could not parse agent output as AgentOutput for agent ${delegateAgent.name}: ${(e as Error).message}. Treating as plain text or error.`);
                    }
                } else {
                     logger.error(`Agent ${delegateAgent.name} returned null result for task: ${step.description}`);
                }
                context.next();
            }
            logger.info(`System has completed workflow round ${context.roundNum}.`);
        }
        logger.info("--- Workflow Complete ---");
    }

    private _updateAgentPrompt(session: Session, agentName: string, newPrompt: string): void {
        if (!agentName || !newPrompt) return;

        if (!this.orchestrator || !this.session) {
            logger.warn("Orchestrator or its team is not initialized. Cannot update agent prompt.");
            return;
        }

        // Combine team agents and session agents for a comprehensive search
        const allAgents = [
            ...(this.orchestrator.team ? Object.values(this.orchestrator.team) : []),
            ...this.session.agents
        ];
        
        // Try to find by name first, then by role
        let targetAgent = allAgents.find(agent => agent.name.toLowerCase() === agentName.toLowerCase());
        if (!targetAgent) {
            targetAgent = allAgents.find(agent => agent.role.toLowerCase() === agentName.toLowerCase());
        }

        if (targetAgent) {
            targetAgent.updateSystemPrompt(newPrompt);
            logger.info(`Agent '${targetAgent.name}' (matched by '${agentName}') system prompt updated.`);
        } else {
            logger.warn(`Target agent '${agentName}' not found for prompt update.`);
        }
    }

    private _instantiateAgent(spec: AgentSpec, prompts: Map<string, string>, allAgentSpecsMap: Map<string, AgentSpec>): Agent {
        const promptKey = `${spec.name.toLowerCase()}_instructions.txt`;
        const systemPrompt = prompts.get(promptKey) || "";
        if (!systemPrompt) {
            logger.warn(`Prompt for agent '${spec.name}' not found with key '${promptKey}'. Using empty system prompt.`);
        }

        const model = spec.model || this.defaultModel;
        let agent: Agent;

        // Use specific subclasses if defined, otherwise default to Agent
        if (spec.role === 'Orchestrator') {
            agent = new Orchestrator(spec.name, spec.role, spec.goal, model, systemPrompt);
        } else {
            agent = new Agent(spec.name, spec.role, spec.goal, model, systemPrompt);
        }

        // Handle delegation and team members recursively
        if (spec.delegation && spec.team) {
            // Ensure agent has a team property if it's an Orchestrator or similar delegating agent
            if (!agent.team) {
                 agent.team = {};
            }
            (agent as Orchestrator).team = {}; // Explicitly cast and assign for clarity
            for (const teamMemberName of spec.team) {
                const memberSpec = allAgentSpecsMap.get(teamMemberName.toLowerCase());
                if (memberSpec) {
                    const memberAgent = this._instantiateAgent(memberSpec, prompts, allAgentSpecsMap); // Recursive call
                    (agent as Orchestrator).team[teamMemberName] = memberAgent;
                } else {
                    logger.warn(`Team member '${teamMemberName}' not found in agent specs. Skipping.`);
                }
            }
        }

        return agent;
    }

    private _loadConfig(configPath: string): RuntimeConfig {
        logger.info(`Loading configuration from: ${configPath}`);
        try {
            if (fs.existsSync(configPath)) {
                const fileContents = fs.readFileSync(configPath, 'utf-8');
                return yaml.load(fileContents) as RuntimeConfig;
            } else {
                logger.warn(`Configuration file not found at ${configPath}. Using default settings.`);
                return {};
            }
        } catch (e: any) {
            logger.error(`Error loading configuration file ${configPath}: ${e.message}`);
            return {};
        }
    }

    private _loadAgentTemplates(agentsDir: string): AgentSpec[] {
        logger.info(`Loading agent templates from: ${agentsDir}`);
        try {
            if (!fs.existsSync(agentsDir)) {
                logger.warn(`Agents directory not found at ${agentsDir}. No agents will be loaded.`);
                return [];
            }
            const agentFiles = fs.readdirSync(agentsDir).filter(file => file.endsWith('.yaml'));
            const templates: AgentSpec[] = [];
            for (const agentFile of agentFiles) {
                const filePath = path.join(agentsDir, agentFile);
                const fileContents = fs.readFileSync(filePath, 'utf-8');
                const template = yaml.load(fileContents) as AgentSpec;
                // Resolve prompt path relative to the agent file's directory
                if (template.system_prompt) {
                    const baseDir = path.dirname(filePath);
                    template.system_prompt = path.resolve(baseDir, template.system_prompt);
                }
                templates.push(template);
            }
            logger.info(`${templates.length} agent templates loaded.`);
            return templates;
        } catch (e: any) {
            logger.error(`Error loading agent templates from ${agentsDir}: ${e.message}`);
            return [];
        }
    }

    private _loadPrompts(promptsDir: string): Map<string, string> {
        logger.info(`Loading prompts from: ${promptsDir}`);
        const prompts = new Map<string, string>();
        try {
            if (!fs.existsSync(promptsDir)) {
                logger.warn(`Prompts directory not found at ${promptsDir}. No prompts will be loaded.`);
                return prompts;
            }
            const promptFiles = fs.readdirSync(promptsDir).filter(file => file.endsWith('.txt'));
            for (const promptFile of promptFiles) {
                const filePath = path.join(promptsDir, promptFile);
                const content = readFile(filePath);
                if (!content.startsWith('Error:')) {
                    prompts.set(promptFile, content);
                }
            }
            logger.info(`${prompts.size} prompts loaded.`);
            return prompts;
        } catch (e: any) {
            logger.error(`Error loading prompts from ${promptsDir}: ${e.message}`);
            return prompts;
        }
    }
}
