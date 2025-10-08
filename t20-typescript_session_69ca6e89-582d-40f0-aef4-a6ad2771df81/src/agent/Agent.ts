import { LLM } from '../llm/LLM';
import { Session } from '../core/Session';
import { ExecutionContext } from '../core/ExecutionContext';
import { AgentOutputSchema, AgentOutput, Artifact, File, Plan, Role, Team, Prompt, Task } from '../custom_types';
import { Logger } from '../logger/Logger';
import { v4 as uuidv4 } from 'uuid';

const logger = Logger.getInstance();

// Define interfaces for agent specifications and prompts for clarity
export interface AgentSpec {
  name: string;
  role: string;
  goal: string;
  model?: string;
  systemPromptPath?: string; // Path to the system prompt file
  team?: string[]; // For nested delegation
}

export interface PromptSpec {
  agent: string;
  role: string;
  systemPrompt: string;
}

// Represents an item stored in the ExecutionContext's memory
export class ContextItem {
  constructor(
    public name: string,
    public content: any,
    public step: Task // The task during which this item was recorded
  ) {}
}

export class Agent {
  public name: string;
  public role: string;
  public goal: string;
  public model: string;
  public systemPrompt: string;
  public llm: LLM;
  public team: Record<string, Agent> = {}; // For agents that delegate tasks

  constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
    this.name = name;
    this.role = role;
    this.goal = goal;
    this.model = model;
    this.systemPrompt = systemPrompt;
    logger.info(`Agent instance created: ${this.name} (Role: ${this.role}, Goal: ${this.goal}, Model: ${this.model})`);
    this.llm = LLM.factory(model); // Use factory to get LLM instance
  }

  /**
   * Updates the agent's system prompt.
   * @param newPrompt The new system prompt content.
   */
  public updateSystemPrompt(newPrompt: string): void {
    this.systemPrompt = newPrompt;
    logger.info(`Agent ${this.name}'s system prompt updated.`);
  }

  /**
   * Executes a task based on the current execution context.
   * @param context The ExecutionContext containing plan, session, and step information.
   * @returns A Promise resolving to the agent's output (JSON string) or null.
   */
  public async executeTask(context: ExecutionContext): Promise<string | null> {
    const task = context.currentStep();
    const requiredTaskIds = ['initial', ...task.requires];

    // Record the system prompt used for this execution
    await context.saveArtifact(`${this.name}_system_prompt.txt`, this.systemPrompt);

    // Gather artifacts from previous steps based on task requirements
    const relevantArtifacts = Object.values(context.items).filter(item =>
      requiredTaskIds.includes(item.step.id)
    );

    const previousArtifactsString = relevantArtifacts.map(artifact =>
      `--- Artifact '${artifact.name}' from (${artifact.step.role}) in [${artifact.step.id}]:\n${artifact.content}`
    ).join('\n\n');

    // Construct the prompt for the LLM
    const promptParts: string[] = [
      `The overall goal is: '${context.plan.highLevelGoal}'`,
      `Your role's specific goal is: '${this.goal}'`,
      `Your specific sub-task is: '${task.description}'`,
      `Team roles definition:\n${JSON.stringify(context.plan.roles, null, 2)}`,
    ];

    if (previousArtifactsString) {
      promptParts.push(`Please use the following outputs from other agents as your input:\n${previousArtifactsString}`);
    }

    const fullPrompt = promptParts.join('\n\n');
    await context.saveArtifact(`${this.name}_task_prompt.txt`, fullPrompt);
    logger.debug(`Executing task '${task.id}' for agent '${this.name}' with prompt:\n${fullPrompt}`);

    try {
      // Generate content using the LLM
      const response = await this.llm.generateContent({
        modelName: this.model,
        contents: fullPrompt,
        systemInstruction: this.systemPrompt,
        temperature: 0.7, // Default temperature
        responseMimeType: 'application/json', // Expect JSON output for structured responses
        responseSchema: AgentOutputSchema // Use AgentOutput schema for parsing
      });

      let agentOutput: AgentOutput;
      if (typeof response === 'object' && response !== null && AgentOutputSchema.safeParse(response).success) {
        agentOutput = response;
      } else {
        // If response is a string, attempt to parse it as JSON and then validate
        agentOutput = AgentOutputSchema.parse(JSON.parse(response));
      }

      if (agentOutput.artifact) {
        await context.recordContextItem(`${this.name}_${task.id}_${context.roundNum}`, agentOutput.artifact);
      }

      // Return the JSON string representation of the AgentOutput
      return JSON.stringify(agentOutput, null, 4);

    } catch (error) {
      logger.error(`Error during LLM content generation for agent ${this.name}, task ${task.id}:`, error);
      // Record the error as an artifact
      await context.saveArtifact(`${this.name}_task_error_${task.id}.txt`, (error as Error).message);
      throw error; // Re-throw the error to be caught by the System's runner
    }
  }
}

/**
 * Finds an agent in a list by its role.
 * @param agents List of Agent objects.
 * @param role The role of the agent to find.
 * @returns The found Agent object, or undefined if not found.
 */
export function findAgentByRole(agents: Agent[], role: string): Agent | null {
  logger.debug(`Searching for agent with role: ${role} in agents: ${agents.map(a => a.name).join(', ')}`);
  return agents.find(agent => agent.role.toLowerCase() === role.toLowerCase()) || null;
}
