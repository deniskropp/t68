import { Session } from './session';
import { Plan, Task, Artifact, Prompt, Any, ContextItem, AgentMap } from '../custom_types';
import { LLM } from '../llm';

export class ExecutionContext {
    public session: Session;
    public plan: Plan;
    public current_step_index: number;
    public round_num: number;
    private context_items: Map<string, ContextItem>;

    constructor(session: Session, plan: Plan, step_index: number, round_num: number) {
        this.session = session;
        this.plan = plan;
        this.current_step_index = step_index;
        this.round_num = round_num;
        this.context_items = new Map();
    }

    public next(): void {
        this.current_step_index++;
    }

    public reset(): void {
        this.current_step_index = 0;
    }

    public current_step(): Task {
        if (this.current_step_index >= this.plan.tasks.length) {
            throw new Error('Attempted to access step beyond the plan length.');
        }
        return this.plan.tasks[this.current_step_index];
    }

    public record_artifact(key: string, value: Any, mem: boolean = false): void {
        this.session.add_artifact(key, value);
        if (mem) {
            this.context_items.set(key, { value: value, timestamp: new Date() });
        }
    }

    public record_initial(key: string, value: Any): void {
        this.context_items.set(key, { value: value, timestamp: new Date() });
        // Optionally, also record initial artifacts in the session if they are meant to be persistent
        // this.session.add_artifact(key, value);
    }

    public get_context_item(key: string): Any | undefined {
        const item = this.context_items.get(key);
        return item ? item.value : undefined;
    }

    public get_all_context_items(): Map<string, ContextItem> {
        return new Map(this.context_items);
    }

    public get_artifacts_for_step(): Artifact[] {
        const currentTask = this.current_step();
        const recordedArtifacts: Artifact[] = [];

        // This logic needs refinement: how do we know which artifacts belong to which step?
        // For now, let's assume artifacts are named in a way that implies their origin or are directly passed.
        // A more robust approach would involve the Session tracking artifacts per step or task.

        // Placeholder: If artifacts are directly recorded with keys related to tasks, retrieve them.
        // Example: If task T1 recorded artifact 'T1_output.txt', and current task is T2 which requires T1's output.
        // This requires a more sophisticated artifact management system.

        // For now, let's return artifacts recorded in the session that might be relevant.
        // This might include artifacts from previous steps or initial artifacts.
        const artifactNames = this.session.list_artifacts();
        artifactNames.forEach(name => {
            const content = this.session.get_artifact(name);
            if (content !== null) {
                 // This is a simplification. Ideally, we'd map artifacts to specific tasks.
                 // Here, we assume any artifact might be relevant if not explicitly excluded.
                 // A better approach might be to have tasks declare their artifact dependencies.
                recordedArtifacts.push({
                    task: currentTask.id, // Assigning current task ID as placeholder
                    files: [{ path: name, content: content }]
                });
            }
        });

        return recordedArtifacts;
    }

    public get_llm_for_agent(agentModel: string): LLM {
        const llm = this.session.get_llm(agentModel);
        if (!llm) {
            throw new Error(`LLM for agent model '${agentModel}' not found in session.`);
        }
        return llm;
    }

    public update_agent_prompts(prompts: Prompt[] | undefined): void {
        if (!prompts) return;

        // Create a map of agent names to their current instances for quick lookup
        const agentMap: AgentMap = new Map();
        this.session.agents.forEach(agent => agentMap.set(agent.name, agent));

        prompts.forEach(promptUpdate => {
            const agentInstance = agentMap.get(promptUpdate.agent);
            if (agentInstance) {
                if (promptUpdate.role) {
                    // Optionally update role if needed, though typically role is static
                    // agentInstance.role = promptUpdate.role; 
                }
                if (promptUpdate.system_prompt) {
                    agentInstance.updateSystemPrompt(promptUpdate.system_prompt);
                }
            } else {
                console.warn(`Attempted to update prompt for unknown agent: ${promptUpdate.agent}`);
            }
        });
    }
}
