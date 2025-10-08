"""This module defines the core Agent class and related functionalities.

It includes the agent's lifecycle methods, task execution logic, and
helper functions for agent instantiation and discovery.
"""

import { LLM, LLMResponse } from "./llm";
import { ExecutionContext, Session } from "./core";
import { AgentOutput, Plan, Task, File, Role, Team, Prompt } from "./custom_types";
import { readFileSync } from 'fs';
import * as path from 'path';
import { z } from "zod";

// Mock logger for demonstration purposes. In a real application, this would be configured properly.
const logger = {
    info: (msg: string) => console.log(`INFO: ${msg}`),
    warn: (msg: string) => console.warn(`WARN: ${msg}`),
    error: (msg: string) => console.error(`ERROR: ${msg}`),
    debug: (msg: string) => console.debug(`DEBUG: ${msg}`),
    log: (msg: string) => console.log(msg) // Generic log for console output
};

/**
 * Represents a runtime agent instance.
 * Agents are responsible for executing tasks based on the plan and context.
 */
abstract class Agent {
    name: string;
    role: string;
    goal: string;
    model: string;
    systemPrompt: string;
    llm: LLM;
    /** For orchestrator delegation, maps team member names to Agent instances. */
    team?: Record<string, Agent>; 

    /**
     * Constructs an Agent instance.
     * @param name - The unique name of the agent.
     * @param role - The role the agent plays in the system.
     * @param goal - The specific goal the agent aims to achieve.
     * @param model - The LLM model to be used by the agent.
     * @param systemPrompt - The system prompt to guide the agent's behavior.
     */
    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        this.name = name;
        this.role = role;
        this.goal = goal;
        this.model = model;
        this.systemPrompt = systemPrompt;
        logger.info(`Agent instance created: ${this.name} (Role: ${this.role}, Model: ${this.model})`);
        // Lazily initialize LLM to avoid issues during agent instantiation if LLM factory fails
        // This ensures that LLM.factory is called only when needed.
        this.llm = LLM.factory(model);
    }

    /**
     * Updates the agent's system prompt dynamically.
     * This allows for runtime adjustments to the agent's behavior.
     * @param newPrompt - The new system prompt content.
     */
    updateSystemPrompt(newPrompt: string): void {
        this.systemPrompt = newPrompt;
        logger.info(`Agent ${this.name}'s system prompt updated.`);
    }

    /**
     * Executes a task assigned to this agent based on the provided execution context.
     * This method orchestrates the process of gathering necessary information, 
     * constructing the prompt, interacting with the LLM, and recording the output.
     *
     * @param context - The `ExecutionContext` containing the current state, plan, and artifacts.
     * @returns A Promise resolving to the LLM's response string (typically JSON), or null if an error occurs.
     */
    async executeTask(context: ExecutionContext): Promise<string | null> {
        const task = context.currentStep();

        // Record the system prompt used for this task execution for debugging and auditing.
        context.recordArtifact(`${this.name}_prompt.txt`, this.systemPrompt);

        // Identify required artifacts based on the task's dependencies.
        const requiredTaskIds: string[] = ['initial']; // Always include initial artifacts
        requiredTaskIds.push(...task.requires);

        // Collect artifacts from the context that match the required task IDs.
        const requiredArtifacts: { name: string; content: string; step: Task }[] = [];
        for (const key in context.items) {
            const artifact = context.items[key];
            logger.debug(`Checking artifact from ${key} with task ID ${artifact.step.id}`);
            if (requiredTaskIds.includes(artifact.step.id)) {
                requiredArtifacts.push(artifact);
            }
        }

        // Format the collected artifacts into a string for inclusion in the prompt.
        const previousArtifacts = requiredArtifacts
            .map(
                (artifact) =>
                    `--- Artifact '${artifact.name}' from (${artifact.step.role}) in [${artifact.step.id}]:\n${artifact.content}`
            )
            .join('\n\n');

        // Construct the main prompt for the LLM, including goal, role, sub-task, team roles, and previous artifacts.
        const taskPromptParts: string[] = [
            `The overall goal is: '${context.plan.high_level_goal}'`,
            `Your role's specific goal is: '${this.goal}'\n`,
            `Your specific sub-task is: '${task.description}'`,
            // Provide team roles for context. Using JSON.stringify for a structured representation.
            `The team's roles are:\n    ${JSON.stringify(context.plan.roles, null, 2)}` 
        ];

        // Append previous artifacts if they exist.
        if (previousArtifacts) {
            taskPromptParts.push(`Please use the following outputs from the other agents as your input:\n\n${previousArtifacts}\n\n`);
        }

        // Add a final instruction to execute the sub-task.
        taskPromptParts.push(
            `Please execute your sub-task, keeping the overall goal and your role's specific goal in mind to ensure your output is relevant to the project."
        );

        const fullPrompt = taskPromptParts.join('\n\n');

        logger.info(`Agent '${this.name}' is executing task: ${task.description}`);
        logger.debug(`Task requires outputs from task IDs: ${requiredTaskIds.join(', ')}`);
        logger.debug(`Found ${requiredArtifacts.length} required artifacts.`);

        // Execute the task using the LLM via the `run` method.
        const result = await this.run(context, fullPrompt);
        logger.info(`Agent '${this.name}' completed task: ${task.description}`);
        return result;
    }

    /**
     * Handles the core LLM interaction, including sending the prompt, processing the response, and extracting artifacts.
     * This method is responsible for the actual call to the LLM and parsing its output.
     *
     * @param context - The `ExecutionContext` for the current task.
     * @param prompt - The fully constructed prompt string to send to the LLM.
     * @returns A Promise resolving to the LLM's response string (JSON format), or null if an error occurs.
     */
    protected async run(context: ExecutionContext, prompt: string): Promise<string | null> {
        // Record the prompt sent to the LLM for debugging purposes.
        context.recordArtifact(`${this.name}_task.txt`, prompt);

        try {
            // Obtain an LLM instance using the factory pattern.
            const llmInstance = LLM.factory(this.model);

            // Generate content using the LLM.
            const response = await llmInstance.generateContent(
                this.model, // Pass model name to the generation method
                prompt,
                this.systemPrompt,
                0.7, // Default temperature
                'application/json', // Request JSON output for structured responses
                AgentOutput.schema() // Use the Zod schema for AgentOutput for validation
            );

            // Process the LLM response.
            if (response) {
                logger.info(`LLM Response received for ${this.name}.`);
                // Log the main output message.
                if (response.output) {
                    logger.log(`\n--- Output:\n${response.output}\n`);
                }
                // Process and save any artifacts generated by the LLM.
                if (response.artifact && response.artifact.files) {
                    for (const file of response.artifact.files) {
                        logger.log(`\n--- File: ${file.path}\n${file.content}\n`);
                        // Add the file content to the session's artifacts.
                        context.session.addArtifact(file.path, file.content);
                    }
                }
                // Return the full structured response as a JSON string.
                return JSON.stringify(response);
            } else {
                logger.error(`LLM returned null response for ${this.name}.`);
                return null;
            }

        } catch (e) {
            // Log and re-throw any errors encountered during LLM interaction.
            logger.error(`Error executing task for ${this.name}:`, e);
            throw e; 
        }
    }
}

/**
 * Finds an agent in a list by its role.
 * @param agents - An array of Agent objects.
 * @param role - The role string to search for.
 * @returns The first Agent found with the matching role, or undefined if none is found.
 */
export function findAgentByRole(agents: Agent[], role: string): Agent | undefined {
    logger.debug(`Searching for agent with role: ${role} in agents: ${agents.map(agent => agent.name).join(', ')}`);
    return agents.find(agent => agent.role === role);
}

/**
 * Finds an agent in a list by its name.
 * @param agents - An array of Agent objects.
 * @param name - The name string to search for (case-insensitive).
 * @returns The first Agent found with the matching name, or undefined if none is found.
 */
export function findAgentByName(agents: Agent[], name: string): Agent | undefined {
    logger.debug(`Searching for agent with name: ${name} in agents: ${agents.map(agent => agent.name).join(', ')}`);
    return agents.find(agent => agent.name.toLowerCase() === name.toLowerCase());
}

export { Agent };
