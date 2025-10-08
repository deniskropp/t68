"""This module defines the Orchestrator agent and its planning capabilities.

The Orchestrator is a specialized agent responsible for generating, managing,
and executing the workflow plan based on a high-level goal.
"""

import { Agent } from "./agent";
import { Session, ExecutionContext } from "./core";
import { Plan, Task, File, Role, Team, Prompt, AgentOutput } from "./custom_types";
import { readFileSync } from 'fs';
import * as path from 'path';

// Mock logger
const logger = {
    info: (msg: string) => console.log(`INFO: ${msg}`),
    warn: (msg: string) => console.warn(`WARN: ${msg}`),
    error: (msg: string) => console.error(`ERROR: ${msg}`),
    debug: (msg: string) => console.debug(`DEBUG: ${msg}`),
};

/**
 * An agent responsible for creating and managing a plan for multi-agent workflows.
 */
export class Orchestrator extends Agent {
    team?: Record<string, Agent> = {}; // Agents delegated to this orchestrator

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        super(name, role, goal, model, systemPrompt);
    }

    /**
     * Invokes the language model to get a structured plan for the given high-level goal.
     * The plan includes a sequence of tasks and the roles responsible for them.
     * @param session - The current session object.
     * @param highLevelGoal - The high-level goal for which to generate a plan.
     * @param files - A list of files to provide context to the LLM.
     * @returns The generated plan as a Plan object, or null if an error occurs.
     */
    async generatePlan(session: Session, highLevelGoal: string, files: File[] = []): Promise<Plan | null> {
        logger.info(`Orchestrator ${this.name} is generating a plan for: '${highLevelGoal}'`);
        if (!this.llm) {
            logger.error("Orchestrator LLM client not initialized. Cannot generate plan.");
            return null;
        }

        // Construct a description of the available agents and their roles/goals
        const teamDescription = Object.values(this.team || { [this.name]: this })
            .map(
                (agent) =>
                    `- Name: '${agent.name}'\n  Role: 
    ${agent.role}
  Goal: \"${agent.goal}\" `
            )
            .join('\n');

        // Load the general planning prompt template
        // NOTE: In a real TS project, prompts would be imported or loaded dynamically.
        // For now, using a placeholder string.
        const generalPromptTemplate = `You are an expert in planning and task decomposition. Your goal is to break down a high-level objective into a sequence of concrete, actionable tasks for a team of specialized agents. Analyze the provided high-level goal, the available agents and their roles/goals, and any relevant input files to create a detailed plan.`;
        const planningPromptParts: string[] = [generalPromptTemplate.format({
            highLevelGoal: highLevelGoal,
            teamDescription: teamDescription
        })];

        // Include file contents if provided
        const fileSection = files.map(
            (file) => `\n--- File: '${file.path}'\n```\n${file.content}\n````
        ).join('');
        if (fileSection) {
            planningPromptParts.push(fileSection);
        }

        const fullPrompt = planningPromptParts.join('\n\n');
        logger.info(`Orchestrator ${this.name} Planning Prompt:\n${fullPrompt}`);

        session.addArtifact("planning_prompt.txt", fullPrompt);

        try {
            // Use the LLM instance to generate the plan, expecting a Plan object
            const response = await this.llm.generateContent(
                this.model,
                fullPrompt,
                this.systemPrompt,
                0.1, // Lower temperature for deterministic planning
                'application/json', // Expect JSON output
                Plan.schema() // Use Zod schema for validation
            );

            if (response && response.output) { // Assuming response.output contains the plan JSON string or object
                // If the response is already a parsed Plan object, use it directly
                 if (Plan.safeParse(response).success) {
                    return response as Plan;
                }
                // Otherwise, try to parse it as JSON
                try {
                    const planData = JSON.parse(response.output);
                    return Plan.parse(planData); // Use Zod's parse for validation
                } catch (e) {
                    logger.error(`Failed to parse plan JSON from LLM output: ${e}`);
                    return null;
                }
            } else {
                 logger.error("LLM did not return a valid plan structure.");
                 return null;
            }

        } catch (e: any) {
            logger.error(`Error generating plan with Orchestrator ${this.name}: ${e.message}`);
            return null;
        }
    }

    /**
     * Executes a task. For the Orchestrator, this typically means generating a plan.
     * @param context - The execution context.
     * @returns A Promise resolving to the result string, or null.
     */
    async executeTask(context: ExecutionContext): Promise<string | null> {
        // The Orchestrator's primary task is plan generation, which is handled by generatePlan.
        // This method might be called if the Orchestrator is assigned a specific task within a plan.
        // For now, we'll assume its main role is handled externally or during setup.
        // If it needs to execute a task *within* a plan it generated, that logic would go here.
        logger.warn(`Orchestrator ${this.name} executeTask called directly. This might indicate an unexpected workflow.
        Consider using generatePlan or ensure the orchestrator is not assigned tasks within the plan it generates.`);

        // Placeholder: If the orchestrator needs to execute a task, it would likely involve calling its LLM
        // similar to the base Agent's run method, but tailored to its specific task.
        const task = context.currentStep();
        const prompt = `Executing task: ${task.description}\nContext: ${JSON.stringify(context.items)}`;
        return this.run(context, prompt);
    }
}
