import { AgentOutput, Artifact, File, Prompt, Team } from './custom_types';
import { ExecutionContext } from './core/execution_context';
import { LLM } from './llm';

export abstract class Agent {
    public name: string;
    public role: string;
    public goal: string;
    protected model: string;
    protected systemPrompt: string;
    protected llm: LLM | null = null;

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        this.name = name;
        this.role = role;
        this.goal = goal;
        this.model = model;
        this.systemPrompt = systemPrompt;
    }

    public async execute(context: ExecutionContext): Promise<AgentOutput> {
        this.llm = context.get_llm_for_agent(this.model);
        if (!this.llm) {
            throw new Error(`LLM model '${this.model}' not found in session context.`);
        }

        const prompt = await this.preparePrompt(context);
        console.log(`
${this.name} Prompt:
${prompt.substring(0, 500)}...`); // Log a snippet of the prompt

        let response: string;
        try {
            response = await this._run(context, prompt);
        } catch (error: any) {
            console.error(`Error during LLM interaction for ${this.name}: ${error.message}`);
            // Attempt to parse a default/error output if possible, or re-throw
            try {
                return this.parseAgentOutput(`{"output": "Error: ${error.message}", "reasoning": "LLM interaction failed."}`);
            } catch (parseError) {
                 throw new Error(`Failed to execute task and parse error response for ${this.name}: ${error.message}`);
            }
        }

        let agentOutput: AgentOutput;
        try {
            agentOutput = this.parseAgentOutput(response);
        } catch (error: any) {
            console.error(`Failed to parse AgentOutput for ${this.name}: ${error.message}\nResponse: ${response}`);
            // Log the error with more context and re-throw
            throw new Error(`Failed to parse AgentOutput for ${this.name}: ${error.message}. Original response: ${response}`);
        }

        // Record artifacts using ExecutionContext
        if (agentOutput.artifact && agentOutput.artifact.files) {
            agentOutput.artifact.files.forEach(file => {
                // Use ExecutionContext to record artifacts, which then uses Session
                context.record_artifact(file.path, file.content);
            });
        }

        // Update agent prompts if provided
        if (agentOutput.team && agentOutput.team.prompts) {
            context.update_agent_prompts(agentOutput.team.prompts);
        }

        return agentOutput;
    }

    protected abstract preparePrompt(context: ExecutionContext): Promise<string>;

    protected async _run(context: ExecutionContext, prompt: string): Promise<string> {
        // TODO: Replace simulation with actual LLM interaction using context.get_llm_for_agent(this.model)
        // This section is a placeholder for actual LLM calls.
        // In a real implementation, it would use this.llm.generate(prompt);
        console.warn(`Agent ${this.name} is using simulated LLM response.`);
        // Example simulation: return a JSON string representing AgentOutput
        const simulatedResponse = {
            output: `Simulated response from ${this.name} for goal: ${context.plan.high_level_goal}`,
            artifact: {
                task: 'simulated_task_id',
                files: [
                    { path: `${this.name.toLowerCase()}_output.txt`, content: `This is simulated output from ${this.name}.` }
                ]
            },
            team: {
                notes: `Simulation note from ${this.name}`,
                prompts: []
            },
            reasoning: `Simulated reasoning for ${this.name}`
        };
        return JSON.stringify(simulatedResponse);
    }

    protected parseAgentOutput(response: string): AgentOutput {
        try {
            const parsed = JSON.parse(response);
            // Basic validation for required fields
            if (typeof parsed.output !== 'string') {
                throw new Error("AgentOutput must have a 'output' string field.");
            }
            // Ensure artifact and team are structured correctly if present
            if (parsed.artifact && (!Array.isArray(parsed.artifact.files) || typeof parsed.artifact.task !== 'string')) {
                 throw new Error("Invalid 'artifact' structure in AgentOutput.");
            }
            if (parsed.team && (!Array.isArray(parsed.team.prompts) || typeof parsed.team.notes !== 'string')) {
                 throw new Error("Invalid 'team' structure in AgentOutput.");
            }
            return parsed as AgentOutput;
        } catch (error: any) {
            // Log the error with more context
            console.error(`Error parsing AgentOutput for agent ${this.name}: ${error.message}\nResponse causing error: ${response}`);
            // Re-throw a more informative error
            throw new Error(`Failed to parse AgentOutput for ${this.name}: ${error.message}`);
        }
    }

    public updateSystemPrompt(newPrompt: string): void {
        console.log(`Updating system prompt for ${this.name}...`);
        this.systemPrompt = newPrompt;
        // Note: In a more complex system, this might trigger a re-initialization of the LLM client
        // or be handled by the Orchestrator/Session managing agent configurations.
    }
}
