import { LLM, MockLLM, ExecutionContext, Session, Orchestrator, findAgentByRole } from './core';
import { AgentOutput, Artifact, File, Plan, Prompt, Team } from './custom_types';

export class Agent {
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
        // Use LLM factory in a real implementation
        this.llm = LLM.factory(model); 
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

            // Process the response, similar to Python version
            if (response && response.artifact && response.artifact.files) {
                for (const file of response.artifact.files) {
                    console.log(`\n--- File: ${file.path}\n${file.content}\n`);
                    context.session.addArtifact(file.path, file.content);
                }
            }
            
            // Return the structured output, potentially as JSON string
            // Ensure the response is stringified correctly, especially if it's an object
            if (typeof response === 'object' && response !== null) {
                return JSON.stringify(response);
            } else if (typeof response === 'string') {
                return response;
            } else {
                // Handle cases where response might be null or undefined
                return JSON.stringify({ output: 'No content generated' });
            }

        } catch (error) {
            console.error(`Error executing task for ${this.name}:`, error);
            // Return an error object or string to indicate failure
            return JSON.stringify({ output: `Error executing task: ${(error as Error).message}` });
        }
    }

    protected buildTaskPrompt(context: ExecutionContext): string {
        const task = context.currentStep();
        const requiredTaskIds = ['initial', ...task.requires];
        const requiredArtifacts: ContextItem[] = [];

        // Iterate over context.items which is a Map
        for (const [key, artifact] of context.items.entries()) {
            if (requiredTaskIds.includes(artifact.step.id)) {
                requiredArtifacts.push(artifact);
            }
        }

        const previousArtifacts = requiredArtifacts
            .map(artifact => `--- Artifact '${artifact.name}' from (${artifact.step.role}) in [${artifact.step.id}]:\n${artifact.content}`)
            .join('\n\n');

        // Simplified representation of team roles for the prompt
        const teamDescription = context.plan.team ? 
            `The team's roles are:\n    ${JSON.stringify(context.plan.team.roles.map(r => ({ title: r.title, purpose: r.purpose })), null, 2)}\n` :
            '';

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
    team: { [key: string]: Agent } = {};

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        super(name, role, goal, model, systemPrompt);
        console.log(`Orchestrator instance created: ${this.name}`);
    }

    // Add methods like generatePlan here
    async generatePlan(session: Session, highLevelGoal: string, files: File[] = []): Promise<Plan | null> {
        console.log(`Orchestrator ${this.name} is generating plan for: '${highLevelGoal}'`);
        // Placeholder for actual plan generation logic
        const mockPlan: Plan = {
            highLevelGoal: highLevelGoal,
            reasoning: "Mock plan generated by Orchestrator.",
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
        session.addArtifact("planning_prompt.txt", "Mock planning prompt.");
        return mockPlan;
    }
}

export function findAgentByRole(agents: Agent[], role: string): Agent | undefined {
    return agents.find(agent => agent.role === role);
}
