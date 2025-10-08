"""This module provides the core data structures for the multi-agent runtime.

It defines the ExecutionContext for managing workflow state and the Session
for handling artifacts and session-specific data.
"""

import { Plan, Task, ContextItem, Session as ISession, Agent, Artifact } from "./custom_types";
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

// Mock logger for demonstration purposes. In a real application, this would be configured properly.
const logger = {
    info: (msg: string) => console.log(`INFO: ${msg}`),
    warn: (msg: string) => console.warn(`WARN: ${msg}`),
    error: (msg: string) => console.error(`ERROR: ${msg}`),
    debug: (msg: string) => console.debug(`DEBUG: ${msg}`),
};

/**
 * Represents an item stored in the execution context's memory.
 * This class holds the content and associated task for remembered artifacts.
 */
export class ContextItemImpl implements ContextItem {
    name: string;
    content: any;
    step: Task;

    /**
     * Constructs a ContextItemImpl instance.
     * @param name - The name or key of the artifact.
     * @param content - The content of the artifact.
     * @param step - The Task associated with this artifact.
     */
    constructor(name: string, content: any, step: Task) {
        this.name = name;
        this.content = content;
        this.step = step;
    }
}

/**
 * Holds the state and context for a multi-agent workflow execution round.
 * It manages the current step, round number, and stores remembered artifacts.
 */
export class ExecutionContextImpl implements ExecutionContext {
    session: ISession;
    plan: Plan;
    stepIndex: number = 0;
    roundNum: number = 0;
    /** Stores remembered artifacts, keyed by their name. */
    items: Record<string, ContextItem> = {};

    /**
     * Constructs an ExecutionContextImpl instance.
     * @param session - The `Session` object for the current workflow.
     * @param plan - The `Plan` object defining the workflow tasks.
     * @param roundNum - The current round number of the workflow execution.
     */
    constructor(session: ISession, plan: Plan, roundNum: number = 0) {
        this.session = session;
        this.plan = plan;
        this.roundNum = roundNum;
        this.stepIndex = 0;
        logger.debug(`ExecutionContext initialized for round ${this.roundNum}`);
    }

    /**
     * Advances the step index to the next task in the plan.
     * Throws an error if the step index is already at the end of the plan.
     */
    next(): void {
        if (this.stepIndex >= this.plan.tasks.length - 1) {
            // This check prevents advancing beyond the last task, but the loop in System handles termination.
            // It's good practice to ensure valid state transitions.
            logger.debug("Attempted to advance past the last step.");
            // Optionally throw an error or handle gracefully depending on desired behavior
        }
        this.stepIndex++;
        logger.debug(`Moved to next step. Current step index: ${this.stepIndex}`);
    }

    /**
     * Resets the step index to the beginning of the plan (index 0).
     * Typically used at the start of each new round.
     */
    reset(): void {
        this.stepIndex = 0;
        logger.debug("ExecutionContext reset.");
    }

    /**
     * Returns the current task object based on the current step index.
     * @returns The current `Task` object.
     * @throws Error if the step index is out of bounds.
     */
    currentStep(): Task {
        if (this.stepIndex >= this.plan.tasks.length) {
            throw new Error(`Step index ${this.stepIndex} is out of bounds for plan with ${this.plan.tasks.length} tasks.`);
        }
        return this.plan.tasks[this.stepIndex];
    }

    /**
     * Records an artifact generated during a step's execution.
     * The artifact is saved to the session's directory and optionally remembered in the context's memory.
     *
     * @param key - The key (filename) under which to store the artifact.
     * @param value - The content of the artifact.
     * @param mem - If true, the artifact is also stored in the execution context's memory for later retrieval by other tasks.
     */
    recordArtifact(key: string, value: any, mem: boolean = false): void {
        // Construct a unique key for the artifact, including round and step number to prevent overwrites.
        const artifactKey = `__${this.roundNum}/__step_${this.stepIndex}_${key}`;
        this.session.addArtifact(artifactKey, value);
        // If 'mem' is true, store the artifact in the context's memory.
        if (mem) {
            this._rememberArtifact(artifactKey, value);
        }
    }

    /**
     * Records initial artifacts provided at the start of the workflow.
     * These are typically input files or initial configurations.
     *
     * @param key - The key (filename) under which to store the artifact.
     * @param value - The content of the artifact.
     */
    recordInitial(key: string, value: any): void {
        // Use a special task ID 'initial' to distinguish these from regular task artifacts.
        const initialTask: Task = {
            id: 'initial',
            description: 'Initial files provided by the user',
            role: 'User',
            agent: 'User',
            requires: []
        };
        this._rememberArtifact(key, value, initialTask);
        logger.debug(`Initial artifact recorded: ${key}`);
    }

    /**
     * Internal helper method to store an artifact in the context's memory (`items` dictionary).
     * @param key - The key for the artifact.
     * @param value - The content of the artifact.
     * @param step - The `Task` object associated with this artifact. Defaults to the current step if not provided.
     */
    private _rememberArtifact(key: string, value: any, step: Task | null = null): void {
        // Use the current step if no specific step is provided.
        const taskStep = step || this.currentStep(); 
        this.items[key] = new ContextItemImpl(key, value, taskStep);
        logger.debug(`Artifact '${key}' remembered in context memory.`);
    }
}

/**
 * Manages the runtime context for a task, including session ID, artifact storage, and agent management.
 */
export class SessionImpl implements ISession {
    sessionId: string;
    agents: Agent[];
    state: string = "initialized";
    sessionDir: string;
    projectRoot: string;

    /**
     * Constructs a SessionImpl instance.
     * @param agents - An array of `Agent` instances participating in the session.
     * @param projectRoot - The root directory of the project.
     * @param sessionId - An optional session ID. If not provided, a new UUID will be generated.
     */
    constructor(agents: Agent[], projectRoot: string, sessionId?: string) {
        this.sessionId = sessionId || `session_${uuidv4()}`;
        this.agents = agents;
        this.projectRoot = projectRoot;
        // Define the directory for storing session artifacts.
        this.sessionDir = path.join(this.projectRoot, 'sessions', this.sessionId);
        // Ensure the session directory exists.
        fs.mkdirSync(this.sessionDir, { recursive: true });
        logger.info(`Session created: ${this.sessionId} (Directory: ${this.sessionDir})`);
    }

    /**
     * Saves an artifact to the session directory.
     * The content is written as-is if it's a string, or JSON-stringified if it's an object or array.
     *
     * @param name - The name of the artifact file (e.g., 'output.txt', 'config.json').
     * @param content - The content to write to the artifact file. Can be an object, array, or string.
     */
    addArtifact(name: string, content: any): void {
        const artifactPath = path.join(this.sessionDir, name);
        try {
            const dir = path.dirname(artifactPath);
            // Ensure the directory for the artifact exists.
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            // Determine content format: string or JSON.
            let contentToWrite = typeof content === 'string' ? content : JSON.stringify(content, null, 4);
            fs.writeFileSync(artifactPath, contentToWrite, 'utf-8');
            logger.info(`Artifact '${name}' saved in session ${this.sessionId}.`);
        } catch (e: any) {
            // Log any errors encountered during file writing.
            logger.error(`Error saving artifact '${name}': ${e.message}`);
        }
    }

    /**
     * Loads an artifact from the session directory.
     * Attempts to parse JSON content if the filename ends with '.json'.
     *
     * @param name - The name of the artifact file to load.
     * @returns The content of the artifact (parsed JSON if applicable), or null if the file is not found or an error occurs.
     */
    getArtifact(name: string): any {
        const artifactPath = path.join(this.sessionDir, name);
        try {
            // Check if the artifact file exists.
            if (fs.existsSync(artifactPath)) {
                const content = fs.readFileSync(artifactPath, 'utf-8');
                // If the file is a JSON, parse it.
                if (name.endsWith('.json')) {
                    return JSON.parse(content);
                }
                // Otherwise, return the raw content.
                return content;
            }
            logger.warn(`Artifact '${name}' not found in session ${this.sessionId}.`);
            return null;
        } catch (e: any) {
            // Log any errors during file reading or JSON parsing.
            logger.error(`Error retrieving artifact '${name}': ${e.message}`);
            return null;
        }
    }
}

// Export implementations for use in other modules.
export { ExecutionContextImpl, SessionImpl };
