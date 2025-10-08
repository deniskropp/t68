"""This module defines the core System class for the multi-agent runtime.

It encapsulates the state and behavior of the entire system, including
configuration loading, agent instantiation, and workflow execution.
"""

import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';

import { Agent, findAgentByRole, findAgentByName } from "./agent";
import { SessionImpl, ExecutionContextImpl } from "./core";
import { Orchestrator } from "./orchestrator";
import { AgentOutput, Plan, File, Role, Team, Prompt } from "./custom_types";
import { LLM } from "./llm";

// Constants for directory and file names
const AGENTS_DIR_NAME = "agents";
const CONFIG_DIR_NAME = "config";
const PROMPTS_DIR_NAME = "prompts";
const RUNTIME_CONFIG_FILENAME = "runtime.yaml";

// Mock logger
const logger = {
    info: (msg: string) => console.log(`INFO: ${msg}`),
    warn: (msg: string) => console.warn(`WARN: ${msg}`),
    error: (msg: string) => console.error(`ERROR: ${msg}`),
    debug: (msg: string) => console.debug(`DEBUG: ${msg}`),
};

/**
 * Represents the entire multi-agent system, handling setup, execution, and state.
 */
export class System {
    private rootDir: string;
    private defaultModel: string;
    private config: Record<string, any> = {};
    private agents: Agent[] = [];
    private session: SessionImpl | null = null;
    private orchestrator: Orchestrator | null = null;

    constructor(rootDir: string, defaultModel: string = "ollama:llama3") {
        this.rootDir = rootDir;
        this.defaultModel = defaultModel;
        logger.info(`System initialized with root directory: ${this.rootDir}`);
    }

    /**
     * Sets up the system by loading configurations and instantiating agents.
     * @param orchestratorName - The name of the orchestrator to use (optional).
     * @throws {Error} If no agents or orchestrator can be set up.
     */
    setup(orchestratorName?: string): void {
        logger.info("--- System Setup ---");
        console.log(`Using default model: ${this.defaultModel}`);

        this.config = this.loadConfig(path.join(this.rootDir, CONFIG_DIR_NAME, RUNTIME_CONFIG_FILENAME));
        const agentSpecs = this.loadAgentTemplates(path.join(this.rootDir, AGENTS_DIR_NAME), this.config);
        const prompts = this.loadPrompts(path.join(this.rootDir, PROMPTS_DIR_NAME));

        // Determine all unique agent names mentioned in delegation
        const delegatedAgents = new Set<string>();
        agentSpecs.forEach(spec => {
            if (spec.delegation && spec.delegation.team) {
                spec.delegation.team.forEach((member: string) => delegatedAgents.add(member.toLowerCase()));
            }
        });

        const instantiatedAgents: Agent[] = [];
        for (const spec of agentSpecs) {
            const agentNameLower = spec.name.toLowerCase();
            // Only instantiate agents that are not delegated to another agent (top-level agents)
            if (!delegatedAgents.has(agentNameLower)) {
                const agent = this.instantiateAgent(spec, prompts, agentSpecs);
                if (agent) {
                    instantiatedAgents.push(agent);
                }
            }
        }
        this.agents = instantiatedAgents;

        if (!this.agents.length) {
            throw new Error("No agents could be instantiated. System setup failed.");
        }

        let orchestratorAgent: Agent | undefined;
        if (orchestratorName) {
            orchestratorAgent = findAgentByName(this.agents, orchestratorName);
        } else {
            orchestratorAgent = findAgentByRole(this.agents, 'Orchestrator');
        }

        if (!orchestratorAgent) {
            const errorMsg = orchestratorName
                ? `Orchestrator with name '${orchestratorName}' not found.`
                : "Orchestrator with role 'Orchestrator' not found.";
            throw new Error(`${errorMsg} System setup failed.`);
        }

        if (!(orchestratorAgent instanceof Orchestrator)) {
            throw new Error(`Agent '${orchestratorAgent.name}' is not a valid Orchestrator instance. System setup failed.`);
        }

        this.orchestrator = orchestratorAgent;
        this.session = new SessionImpl(this.agents, this.rootDir);
        logger.info("--- System Setup Complete ---");
    }

    /**
     * Starts the system workflow by generating a plan.
     * @param highLevelGoal - The initial goal for the system.
     * @param files - Initial files to be included in the context.
     * @returns The generated Plan object.
     * @throws {Error} If the system is not set up or if plan generation fails.
     */
    start(highLevelGoal: string, files: File[] = []): Plan {
        if (!this.orchestrator || !this.session) {
            throw new Error("System is not set up. Please call setup() before start().");
        }

        const plan = this.orchestrator.generatePlan(this.session, highLevelGoal, files);
        if (!plan) {
            throw new Error("Orchestration failed: Could not generate a valid plan.");
        }

        logger.debug(JSON.stringify(plan, null, 2));
        console.log(`\n\nInitial Plan: ${JSON.stringify(plan, null, 4)}\n\n\n`);
        this.session.addArtifact("initial_plan.json", plan);

        return plan;
    }

    /**
     * Runs the main workflow execution loop.
     * @param plan - The Plan object defining the workflow.
     * @param rounds - The number of rounds to execute the workflow.
     * @param files - Initial files to be included in the context for each round.
     * @throws {Error} If the system is not set up or if execution fails.
     */
    async run(plan: Plan, rounds: int = 1, files: File[] = []): Promise<void> {
        if (!this.orchestrator || !this.session) {
            throw new Error("System is not set up. Please call start() before run().");
        }

        logger.info("--- Starting Workflow ---");

        // Initialize context for the first round
        let context = new ExecutionContextImpl(this.session, plan, 0);

        // Record initial files for the first round
        context.recordInitial("initial_files", {
            task: 'initial',
            files: files
        });

        for (let roundNum = 1; roundNum <= rounds; roundNum++) {
            logger.info(`System is starting workflow round ${roundNum} for goal: '${plan.highLevelGoal}'`);
            context.roundNum = roundNum;
            context.reset(); // Reset step index for the new round

            // Create a map of agent names to agent instances for quick lookup
            const agentMap = new Map<string, Agent>(this.agents.map(agent => [agent.name.toLowerCase(), agent]));
            // Add orchestrator to the map if not already present
            if (this.orchestrator && !agentMap.has(this.orchestrator.name.toLowerCase())) {
                agentMap.set(this.orchestrator.name.toLowerCase(), this.orchestrator);
            }

            while (context.stepIndex < plan.tasks.length) {
                const step = context.currentStep();
                let delegateAgent = agentMap.get(step.agent.toLowerCase());

                // Fallback to orchestrator if agent is not found or if the step is assigned to orchestrator
                if (!delegateAgent || step.agent.toLowerCase() === this.orchestrator.name.toLowerCase()) {
                    logger.warn(`Agent '${step.agent}' not found or step assigned to orchestrator. Using orchestrator as fallback.`);
                    delegateAgent = this.orchestrator;
                }

                logger.info(`Agent '${delegateAgent.name}' is executing step ${context.stepIndex + 1}/${plan.tasks.length}: '${step.description}' (Role: ${step.role})`);

                try {
                    const result = await delegateAgent.executeTask(context);
                    if (result) {
                        // Record the raw result as an artifact, and parse if it's AgentOutput
                        context.recordArtifact(`${delegateAgent.name}_result.txt`, result, true);
                        try {
                            const agentOutput = AgentOutput.parse(JSON.parse(result)); // Use Zod parse
                            if (agentOutput.team && agentOutput.team.prompts) {
                                logger.info(`Agent ${delegateAgent.name} provided new prompts.`);
                                agentOutput.team.prompts.forEach(promptData => {
                                    this._updateAgentPrompt(promptData.agent, promptData.system_prompt);
                                });
                            }
                        } catch (e) {
                            logger.warn(`Could not parse agent output as AgentOutput for agent ${delegateAgent.name}: ${e}. Treating as plain text.`);
                        }
                    } else {
                        logger.warn(`Task ${step.description} by agent ${delegateAgent.name} produced no result.`);
                    }
                } catch (error) {
                    logger.error(`Error during execution of task '${step.description}' by agent '${delegateAgent.name}':`, error);
                    // Decide whether to stop the workflow or continue
                    // For now, we'll log the error and continue to the next step/round
                }
                context.next(); // Move to the next step
            }
            logger.info(`System has completed workflow round ${roundNum}.`);
        }
        logger.info("--- Workflow Complete ---");
    }

    /**
     * Updates an agent's system prompt.
     * @param agentNameOrRole - The name or role of the agent to update.
     * @param newPrompt - The new system prompt.
     */
    private _updateAgentPrompt(agentNameOrRole: string, newPrompt: string): void {
        if (!agentNameOrRole || !newPrompt) {
            return;
        }

        if (!this.orchestrator) {
            logger.warn("Orchestrator not initialized. Cannot update agent prompt.");
            return;
        }

        // Try to find the agent by name first, then by role
        let targetAgent = findAgentByName(this.agents, agentNameOrRole);
        if (!targetAgent) {
            targetAgent = findAgentByRole(this.agents, agentNameOrRole);
        }
        // Also check delegated agents if the orchestrator has a team
        if (!targetAgent && this.orchestrator.team) {
            targetAgent = findAgentByName(Object.values(this.orchestrator.team), agentNameOrRole);
            if (!targetAgent) {
                targetAgent = findAgentByRole(Object.values(this.orchestrator.team), agentNameOrRole);
            }
        }

        if (targetAgent) {
            targetAgent.updateSystemPrompt(newPrompt);
            logger.info(`Agent '${targetAgent.name}' (matched by '${agentNameOrRole}') system prompt updated.`);
        } else {
            logger.warn(`Target agent '${agentNameOrRole}' not found for prompt update.`);
        }
    }

    /**
     * Instantiates an Agent (or a subclass) based on the provided specification.
     * @param agentSpec - A dictionary containing the agent's specifications.
     * @param prompts - A dictionary of available system prompts.
     * @param allAgentSpecs - A list of all agent specifications for team resolution.
     * @returns An instantiated Agent object, or null if instantiation fails.
     */
    private instantiateAgent(agentSpec: Record<string, any>, prompts: Record<string, string>, allAgentSpecs: Record<string, any>[]): Agent | null {
        const promptKey = `${agentSpec.name.toLowerCase()}_instructions.txt`;
        const systemPrompt = prompts[promptKey] || agentSpec.system_prompt || ""; // Fallback to inline prompt or empty

        if (!systemPrompt && !prompts[promptKey]) {
            logger.warn(`System prompt for agent '${agentSpec.name}' not found. Using empty prompt.`);
        }

        let agent: Agent;
        // Specific instantiation for Orchestrator
        if (agentSpec.role.toLowerCase() === 'orchestrator') {
            agent = new Orchestrator(
                agentSpec.name,
                agentSpec.role,
                agentSpec.goal,
                agentSpec.model || this.defaultModel,
                systemPrompt
            );
        } else {
            // Generic Agent instantiation
            agent = new Agent( // Assuming Agent is a concrete class here, otherwise use an abstract base
                agentSpec.name,
                agentSpec.role,
                agentSpec.goal,
                agentSpec.model || this.defaultModel,
                systemPrompt
            );
        }

        // Handle delegation and team setup
        if (agentSpec.delegation && agentSpec.delegation.team) {
            agent.team = {};
            for (const teamMemberName of agentSpec.delegation.team) {
                const memberSpec = allAgentSpecs.find(
                    (s: Record<string, any>) => s.name.toLowerCase() === teamMemberName.toLowerCase()
                );

                if (memberSpec) {
                    // Recursively instantiate team members
                    const memberAgent = this.instantiateAgent(memberSpec, prompts, allAgentSpecs);
                    if (memberAgent) {
                        agent.team[teamMemberName] = memberAgent;
                    }
                } else {
                    logger.warn(`Team member '${teamMemberName}' not found in agent specs. Skipping.`);
                }
            }
        }
        return agent;
    }

    /**
     * Loads the runtime configuration from a YAML file.
     * @param configPath - The absolute path to the configuration file.
     * @returns The loaded configuration.
     */
    private loadConfig(configPath: string): Record<string, any> {
        logger.info(`Loading configuration from: ${configPath}`);
        try {
            const configFileContent = fs.readFileSync(configPath, 'utf-8');
            return yaml.load(configFileContent) as Record<string, any>;
        } catch (e: any) {
            logger.error(`Error loading config file ${configPath}: ${e.message}`);
            return {}; // Return empty config on error
        }
    }

    /**
     * Loads all agent specifications from YAML files within a specified directory.
     * @param agentsDir - The absolute path to the directory containing agent YAML files.
     * @returns A list of agent specifications.
     */
    private loadAgentTemplates(agentsDir: string, config: Record<string, any>): Record<string, any>[] {
        logger.info(`Loading agent templates from: ${agentsDir}`);
        const agentFiles = fs.readdirSync(agentsDir).filter(f => f.endsWith('.yaml'));
        const templates: Record<string, any>[] = [];
        for (const agentFile of agentFiles) {
            const filePath = path.join(agentsDir, agentFile);
            try {
                const fileContent = fs.readFileSync(filePath, 'utf-8');
                const template = yaml.load(fileContent) as Record<string, any>;
                // Resolve prompt path relative to the agent file's directory if specified
                if (template.system_prompt && typeof template.system_prompt === 'string') {
                    const baseDir = path.dirname(filePath);
                    template.system_prompt = path.resolve(baseDir, template.system_prompt);
                }
                template.model = template.model || config.default_model || this.defaultModel;
                templates.push(template);
            } catch (e: any) {
                logger.error(`Error loading agent template ${filePath}: ${e.message}`);
            }
        }
        logger.info(`${templates.length} agent templates loaded.`);
        return templates;
    }

    /**
     * Loads all system prompts from text files within a specified directory.
     * @param promptsDir - The absolute path to the directory containing prompt text files.
     * @returns A dictionary of prompt filenames and their content.
     */
    private loadPrompts(promptsDir: string): Record<string, string> {
        logger.info(`Loading prompts from: ${promptsDir}`);
        const promptFiles = fs.readdirSync(promptsDir).filter(f => f.endsWith('.txt'));
        const prompts: Record<string, string> = {};
        for (const promptFile of promptFiles) {
            const filePath = path.join(promptsDir, promptFile);
            try {
                const content = fs.readFileSync(filePath, 'utf-8');
                // Use the filename as the key (e.g., 'orchestrator_instructions.txt')
                prompts[promptFile] = content;
            } catch (e: any) {
                logger.error(`Error loading prompt file ${filePath}: ${e.message}`);
            }
        }
        logger.info(`${Object.keys(prompts).length} prompts loaded.`);
        return prompts;
    }
}
