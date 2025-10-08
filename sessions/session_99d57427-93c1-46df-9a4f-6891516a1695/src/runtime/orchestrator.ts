import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { Agent, Orchestrator } from './agent';
import { Session, ExecutionContext, LLM, MockLLM, LLMGenerateContentResponse } from './core';
import { Plan, File, Task, AgentOutput, Team, Role } from './custom_types';
import { readFile } from './util';
import { logger } from './log';

export class Orchestrator extends Agent {
    team: { [key: string]: Agent } = {};

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        super(name, role, goal, model, systemPrompt);
        logger.info(`Orchestrator instance created: ${this.name}`);
    }

    async generatePlan(session: Session, highLevelGoal: string, files: File[] = []): Promise<Plan | null> {
        logger.info(`Orchestrator ${this.name} is generating a plan for: '${highLevelGoal}'`);
        if (!this.llm || !this.team) {
            logger.error("Orchestrator LLM client or team not initialized. Cannot generate plan.");
            return null;
        }

        // Construct a description of the available agents and their roles/goals
        const teamDescription = Object.values(this.team).map(
            agent => ` - Name: '${agent.name}'\n  Role: 
  Goal: \"${agent.goal}\" `
        ).join('\n');

        // Load the general planning prompt template (assuming it exists)
        // In a real scenario, this path would be resolved more robustly.
        const promptFilePath = path.join(__dirname, '..', 'prompts', 'general_planning.txt');
        const generalPromptTemplate = readFile(promptFilePath);

        if (generalPromptTemplate.startsWith('Error:')) {
            logger.error(`Failed to load planning prompt template: ${generalPromptTemplate}`);
            return null;
        }

        const planningPromptParts: string[] = [
            generalPromptTemplate.replace('{high_level_goal}', highLevelGoal).replace('{team_description}', teamDescription)
        ];

        // Include file contents if provided
        const fileSection = files.map(file => `\n--- File: '${file.path}'\n```\n${file.content}\n````);
        planningPromptParts.push(fileSection.join(''));

        const fullPromptForLLM = planningPromptParts.join('\n\n');
        logger.info(`Orchestrator ${this.name} Planning Prompt:\n${fullPromptForLLM}`);

        session.addArtifact("planning_prompt.txt", fullPromptForLLM);

        try {
            const response = await this.llm.generateContent({
                modelName: this.model,
                contents: fullPromptForLLM,
                systemInstruction: this.systemPrompt,
                temperature: 0.1,
                responseMimeType: 'application/json',
                responseSchema: Plan // Use the imported Plan type
            });

            let plan: Plan;
            // Check if the response is already a Plan object or needs parsing
            if (typeof response === 'object' && response !== null && 'highLevelGoal' in response) {
                 // Assume it's already a parsed Plan object (e.g., from a Pydantic-like schema validation)
                plan = response as Plan;
            } else if (typeof response === 'string') {
                // Attempt to parse the JSON string response
                try {
                    const parsedResponse = JSON.parse(response);
                    // Basic validation: check if it looks like a Plan
                    if (parsedResponse && parsedResponse.tasks && parsedResponse.roles) {
                        plan = parsedResponse as Plan;
                    } else {
                        throw new Error("Parsed JSON does not match Plan structure.");
                    }
                } catch (e) {
                    logger.error(`Failed to parse or validate Plan JSON from string response: ${(e as Error).message}`);
                    // Fallback to a minimal valid plan structure
                    plan = {
                        highLevelGoal: highLevelGoal,
                        reasoning: "Default reasoning due to parsing/validation error.",
                        roles: [],
                        tasks: []
                    };
                }
            } else {
                 logger.error("Unexpected response type from LLM generateContent.");
                 // Fallback to a minimal valid plan structure
                 plan = {
                     highLevelGoal: highLevelGoal,
                     reasoning: "Default reasoning due to unexpected LLM response.",
                     roles: [],
                     tasks: []
                 };
            }

            // Final check for essential plan components
            if (!plan.tasks || !plan.roles) {
                 logger.error("Received an invalid or incomplete plan structure after processing LLM response.");
                 return null; // Indicate failure if critical parts are missing
            }

            return plan;

        } catch (e: any) {
            logger.error(`Error during plan generation for ${this.name}: ${e.message}`);
            logger.error(e.stack);
            return null;
        }
    }
}
