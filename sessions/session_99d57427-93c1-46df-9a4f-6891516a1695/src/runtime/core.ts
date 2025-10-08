import { Plan, Task, Artifact, File, AgentOutput, Team, Prompt, Role } from './custom_types';

// Mock LLM class for demonstration purposes
abstract class LLM {
    abstract generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse>;

    static factory(species: string): LLM {
        console.log(`LLM Factory: Creating LLM instance for species '${species}'`);
        // In a real implementation, this would return instances of actual LLM providers
        // For now, we'll use a MockLLM for all species
        return new MockLLM();
    }
}

interface LLMGenerateContentOptions {
    modelName: string;
    contents: string;
    systemInstruction?: string;
    temperature?: number;
    responseMimeType?: string;
    responseSchema?: any; // Use a more specific type if possible, e.g., typeof BaseModel
}

export interface LLMGenerateContentResponse {
    output: string;
    artifact?: Artifact;
    team?: Team;
    reasoning?: string;
}

// Mock implementation of LLM
class MockLLM extends LLM {
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`MockLLM: Generating content for model ${options.modelName} with prompt: ${options.contents.substring(0, 100)}...`);
        // Simulate a response based on the prompt, mimicking the Python AgentOutput structure
        await new Promise(resolve => setTimeout(resolve, 100)); // Simulate network delay
        
        let mockResponse: LLMGenerateContentResponse = {
            output: `Mock response for prompt starting with: '${options.contents.split('\n')[0]}'`, // Simple mock output
            reasoning: 'Mock reasoning for the generated content.'
        };

        // Simulate artifact creation if responseSchema is AgentOutput or similar structure
        if (options.responseSchema && options.responseSchema.name === 'AgentOutput') {
            mockResponse.artifact = {
                task: 'mock-task-id',
                files: [
                    { path: 'mock/output.txt', content: `Mock content for ${options.modelName} based on prompt.` }
                ]
            };
            // Simulate potential team prompt updates
            mockResponse.team = {
                notes: 'Mock team notes.',
                prompts: [
                    { agent: 'MockAgent', role: 'MockRole', systemPrompt: 'Updated mock prompt.' }
                ]
            };
        }

        return mockResponse;
    }
}

// Represents an artifact generated during execution
export class ContextItem {
    constructor(public name: string, public content: any, public step: Task) {}
}

// Manages the state and context for a multi-agent workflow execution
export class ExecutionContext {
    public session: Session;
    public plan: Plan;
    public stepIndex: number = 0;
    public roundNum: number = 0;
    public items: Map<string, ContextItem> = new Map();

    constructor(session: Session, plan: Plan) {
        this.session = session;
        this.plan = plan;
    }

    next(): void {
        this.stepIndex++;
    }

    reset(): void {
        this.stepIndex = 0;
    }

    currentStep(): Task {
        if (this.stepIndex >= this.plan.tasks.length) {
            throw new Error('Step index out of bounds.');
        }
        return this.plan.tasks[this.stepIndex];
    }

    private _rememberArtifact(key: string, value: any, step: Task | null = null): void {
        const currentStep = step || this.currentStep();
        // Generate a unique key that includes round and step for context isolation
        const artifactKey = `__${this.roundNum}/__step_${this.stepIndex}_${key}`;
        this.items.set(artifactKey, new ContextItem(key, value, currentStep));
    }

    recordArtifact(key: string, value: any, mem: boolean = false): void {
        const artifactKey = `__${this.roundNum}/__step_${this.stepIndex}_${key}`;
        this.session.addArtifact(artifactKey, value);
        if (mem) {
            this._rememberArtifact(artifactKey, value);
        }
    }

    recordInitial(key: string, value: any): void {
        const initialTask: Task = {
            id: 'initial',
            description: 'Initial files provided by the user',
            role: 'User',
            agent: 'User',
            requires: []
        };
        this._rememberArtifact(key, value, initialTask);
    }
}

// Manages the runtime context for a task, including session ID and artifact storage
export class Session {
    public sessionId: string;
    public agents: Agent[] = []; // Type hint will be updated later
    public state: string = "initialized";
    public sessionDir: string;
    public projectRoot: string;

    constructor(projectRoot: string = './', agents: Agent[] = []) {
        this.sessionId = `session_${Date.now()}`;
        this.projectRoot = projectRoot;
        // Use path.join for cross-platform compatibility
        this.sessionDir = path.join(this.projectRoot, 'sessions', this.sessionId);
        this.agents = agents;

        // Ensure session directory exists
        // In a real Node.js environment, you would use 'fs' module:
        // fs.mkdirSync(this.sessionDir, { recursive: true });
        console.log(`Session created: ${this.sessionId} (Directory: ${this.sessionDir})`);
    }

    addArtifact(name: string, content: any): void {
        const artifactPath = path.join(this.sessionDir, name);
        console.log(`Artifact '${name}' saved in session ${this.sessionId}. Path: ${artifactPath}`);
        // In a real Node.js environment, you would write to the file system:
        // fs.writeFileSync(artifactPath, typeof content === 'object' ? JSON.stringify(content, null, 2) : String(content));
    }

    getArtifact(name: string): any {
        const artifactPath = path.join(this.sessionDir, name);
        console.log(`Attempting to retrieve artifact '${name}' from session ${this.sessionId}. Path: ${artifactPath}`);
        // In a real Node.js environment, you would read from the file system:
        // try {
        //     const data = fs.readFileSync(artifactPath, 'utf-8');
        //     if (name.endsWith('.json')) {
        //         return JSON.parse(data);
        //     }
        //     return data;
        // } catch (e) {
        //     console.error(`Error retrieving artifact '${name}': ${e}`);
        //     return null;
        // }
        return null; // Placeholder for actual file reading
    }
}

// Placeholder for Agent class - will be implemented in agent.ts
abstract class Agent {
    name: string;
    role: string;
    goal: string;
    model: string;
    systemPrompt: string;
    llm: LLM;
    team: { [key: string]: Agent } = {}; // For delegation

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        this.name = name;
        this.role = role;
        this.goal = goal;
        this.model = model;
        this.systemPrompt = systemPrompt;
        this.llm = LLM.factory(model); // Use the factory
        console.log(`Agent instance created: ${this.name} (Role: ${this.role}, Model: ${this.model})`);
    }

    updateSystemPrompt(newPrompt: string): void {
        this.systemPrompt = newPrompt;
        console.log(`Agent ${this.name}'s system prompt updated.`);
    }

    async executeTask(context: ExecutionContext): Promise<string | null> {
        console.log(`Agent ${this.name} executing task: ${context.currentStep().description}`);
        const taskPrompt = this.buildTaskPrompt(context);
        context.recordArtifact(`${this.name}_prompt.txt`, taskPrompt);
        
        try {
            const response = await this.llm.generateContent({
                modelName: this.model,
                contents: taskPrompt,
                systemInstruction: this.systemPrompt,
                temperature: 0.7,
                responseMimeType: 'application/json',
                responseSchema: AgentOutput // Assuming AgentOutput is defined and importable
            });

            if (response && response.artifact && response.artifact.files) {
                response.artifact.files.forEach(file => {
                    console.log(`\n--- File: ${file.path}\n${file.content}\n`);
                    this.session.addArtifact(file.path, file.content);
                });
            }
            // Ensure response is stringified correctly
            if (typeof response === 'object' && response !== null) {
                return JSON.stringify(response);
            } else if (typeof response === 'string') {
                return response;
            } else {
                 return JSON.stringify({ output: 'No content generated' });
            }
        } catch (error) {
            console.error(`Error executing task for ${this.name}:`, error);
            return JSON.stringify({ output: `Error executing task: ${(error as Error).message}` });
        }
    }

    protected buildTaskPrompt(context: ExecutionContext): string {
        const task = context.currentStep();
        const requiredTaskIds = ['initial', ...task.requires];
        const requiredArtifacts: ContextItem[] = [];

        for (const [key, artifact] of context.items.entries()) {
            if (requiredTaskIds.includes(artifact.step.id)) {
                requiredArtifacts.push(artifact);
            }
        }

        const previousArtifacts = requiredArtifacts
            .map(artifact => `--- Artifact '${artifact.name}' from (${artifact.step.role}) in [${artifact.step.id}]:\n${artifact.content}`)
            .join('\n\n');

        // Construct team description safely
        let teamDescription = '';
        if (context.plan.team && context.plan.team.roles) {
            teamDescription = `The team's roles are:\n    ${JSON.stringify(context.plan.team.roles.map(r => ({ title: r.title, purpose: r.purpose })), null, 2)}\n`;
        }

        let taskPrompt = [
            `The overall goal is: '${context.plan.highLevelGoal}'`,
            `Your role's specific goal is: '${this.goal}'\n`,
            `Your specific sub-task is: '${task.description}'`,
            teamDescription
        ].join('\n');

        if (previousArtifacts) {
            taskPrompt += `\nPlease use the following outputs from the other agents as your input:\n\n${previousArtifacts}\n\n`;
        }

        taskPrompt += `\nPlease execute your sub-task, keeping the overall goal and your role's specific goal in mind to ensure your output is relevant to the project.`;

        return taskPrompt;
    }
}

// Placeholder for Orchestrator class - will be implemented in orchestrator.ts
export class Orchestrator extends Agent {
    // ... Orchestrator specific implementation ...
}

// Placeholder for System class - will be implemented in system.ts
export class System {
    // ... System specific implementation ...
    config: any = {};
    agents: Agent[] = [];
    session: Session | null = null;
    orchestrator: Orchestrator | null = null;

    constructor(rootDir: string, defaultModel: string = "MockLLM") {
        console.log(`System initialization with rootDir: ${rootDir}`);
        this.session = new Session(rootDir);
    }

    setup(orchestratorName?: string): void {
        console.log("System setup...");
        // Load config, agents, prompts - placeholder logic
        this.config = { logging_level: "INFO" };
        const mockAgent1 = new Agent("Agent1", "Engineer", "Build the thing", "MockLLM", "You are Agent1.");
        const mockAgent2 = new Agent("Agent2", "Designer", "Design the UI", "MockLLM", "You are Agent2.");
        this.agents = [mockAgent1, mockAgent2];
        this.orchestrator = new Orchestrator("OrchestratorAgent", "Orchestrator", "Create plans", "MockLLM", "You are the orchestrator.");
        this.orchestrator.team = { "Agent1": mockAgent1, "Agent2": mockAgent2 };
        this.agents.push(this.orchestrator);
        this.session!.agents = this.agents; // Assign agents to session
        console.log("System setup complete.");
    }

    async start(highLevelGoal: string, files: File[] = []): Promise<Plan> {
        console.log(`Starting workflow for goal: ${highLevelGoal}`);
        if (!this.orchestrator || !this.session) {
            throw new Error("System not set up. Call setup() first.");
        }
        // Mock plan generation
        const mockPlan: Plan = {
            highLevelGoal: highLevelGoal,
            reasoning: "This is a mock plan.",
            roles: [
                { title: "Engineer", purpose: "Builds software" },
                { title: "Designer", purpose: "Designs user interfaces" }
            ],
            tasks: [
                { id: "T1", description: "Initial task", role: "Engineer", agent: "Agent1", requires: [] },
                { id: "T2", description: "Second task", role: "Designer", agent: "Agent2", requires: ["T1"] }
            ],
            team: {
                notes: "Mock team notes.",
                prompts: []
            }
        };
        this.session.addArtifact("initial_plan.json", JSON.stringify(mockPlan, null, 2));
        return mockPlan;
    }

    async run(plan: Plan, rounds: number = 1, files: File[] = []): Promise<void> {
        console.log("Running workflow...");
        if (!this.orchestrator || !this.session) {
            throw new Error("System not set up. Call start() first.");
        }

        const context = new ExecutionContext(this.session, plan);
        context.recordInitial("files", new Artifact({ task: 'initial', files: files }));

        for (context.roundNum = 1; context.roundNum <= rounds; context.roundNum++) {
            console.log(`Starting workflow round ${context.roundNum}...`);
            context.reset();
            while (context.stepIndex < plan.tasks.length) {
                const step = context.currentStep();
                let delegateAgent = this.agents.find(a => a.name === step.agent);
                if (!delegateAgent) {
                    console.warn(`Agent '${step.agent}' not found, falling back to Orchestrator.`);
                    delegateAgent = this.orchestrator;
                }
                if (delegateAgent) {
                    const result = await delegateAgent.executeTask(context);
                    if (result) {
                        context.recordArtifact(`${delegateAgent.name}_result.txt`, result, true);
                        // Process AgentOutput for prompt updates etc.
                        try {
                            const agentOutput: AgentOutput = JSON.parse(result);
                            if (agentOutput.team?.prompts) {
                                console.log(`Agent ${delegateAgent.name} provided new prompts.`);
                                agentOutput.team.prompts.forEach(promptData => {
                                    this._updateAgentPrompt(this.session!, promptData.agent, promptData.systemPrompt);
                                });
                            }
                        } catch (e) {
                            console.warn("Could not parse agent output as AgentOutput.");
                        }
                    } else {
                        console.error(`Agent ${delegateAgent.name} returned null result for task: ${step.description}`);
                    }
                } else {
                    console.error(`Could not find or fallback to an agent for step: ${step.description}`);
                }
                context.next();
            }
            console.log(`Workflow round ${context.roundNum} complete.`);
        }
        console.log("Workflow finished.");
    }

    private _updateAgentPrompt(session: Session, agentName: string, newPrompt: string): void {
        console.log(`Updating prompt for agent: ${agentName}`);
        // Implementation to find and update agent prompt
        const agentToUpdate = session.agents.find(agent => agent.name.toLowerCase() === agentName.toLowerCase());
        if (agentToUpdate) {
            agentToUpdate.updateSystemPrompt(newPrompt);
        } else {
            console.warn(`Agent '${agentName}' not found for prompt update.`);
        }
    }
}

// Exporting core classes and functions
export { LLM, MockLLM, ExecutionContext, Session, Agent, Orchestrator, System };
