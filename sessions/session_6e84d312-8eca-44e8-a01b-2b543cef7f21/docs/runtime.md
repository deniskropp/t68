# TypeScript Runtime Documentation


## Overview

Welcome to the documentation for the **TypeScript Runtime System**. This system is designed to facilitate the execution of multi-agent workflows, providing a robust and flexible environment for building sophisticated AI applications. Our design prioritizes clarity, accessibility, and a clean, minimalist aesthetic, ensuring an informative and visually appealing user experience.

---

*   **Color Palette**: Deep Blue (`#0A2540`), Vibrant Teal (`#1ABC9C`)
*   **Typography**: Inter (body), Fira Code (code)

---

## Table of Contents

*   [Introduction](#introduction)
*   [Getting Started](#getting-started)
*   [Core Concepts](#core-concepts)
*   [API Reference](#api-reference)
*   [Advanced Usage & Tutorials](#advanced-usage--tutorials)
*   [Contribution Guide](#contribution-guide)
*   [Troubleshooting & FAQ](#troubleshooting--faq)

## Introduction

### Overview of Runtime Components

The runtime system is built around several key components that work together to manage and execute agent-based workflows:

*   **`Agent`**: The fundamental building block of the system. Each agent represents an independent entity capable of performing tasks. Agents have defined roles, goals, and can be configured with specific LLM models and system prompts.
*   **`Session`**: Manages the overall state, artifacts, and lifecycle of a workflow execution. It provides a persistent storage mechanism for artifacts and manages the LLM instances available to agents.
*   **`ExecutionContext`**: Holds the context for a specific step or round within a workflow. It includes the current plan, the active task, and a collection of recorded artifacts and initial context items.
*   **`Orchestrator`**: A specialized agent responsible for generating and managing the workflow plan. It interprets the high-level goal and breaks it down into a sequence of actionable tasks.
*   **`LLM`**: An abstract base class that abstracts interactions with Large Language Models. It provides a unified interface for various LLM providers (e.g., OpenAI, Gemini, Ollama) through a factory pattern, allowing for easy integration and interchangeability.
*   **`custom_types`**: Defines the TypeScript interfaces and types used for structured data exchange throughout the system, including `Plan`, `Task`, `File`, `Artifact`, `Prompt`, and `Team`.

## Getting Started

### Installation

To install the runtime, you need Node.js and npm (or yarn) installed. Navigate to the project's root directory and run:

```bash
npm install
```

If you are building from source or want to contribute, you might also need to install TypeScript and development dependencies:

```bash
npm install -D typescript ts-node @types/node
```

### Basic Usage

To run a workflow, you'll typically instantiate agents, configure a session, and then execute tasks within an execution context. Here's a simplified example:

```typescript
import { Agent } from './runtime/agent';
import { Session } from './runtime/core/session';
import { ExecutionContext } from './runtime/core/execution_context';
import { Orchestrator } from './runtime/orchestrator';
import { LLM } from './runtime/llm';
import { Plan, Role, Task, LLMConfig } from './runtime/custom_types';

// Assume necessary imports for custom agents and configurations

async function main() {
    // 1. Configure LLM
    const llmConfig: LLMConfig = {
        provider: 'ollama',
        model: 'llama3',
        baseUrl: 'http://localhost:11434' // Or your Ollama endpoint
    };
    const llm = await LLM.factory(llmConfig);

    // 2. Define Roles and a High-Level Goal
    const roles: Role[] = [
        { title: 'Orchestrator', purpose: 'Manages workflow planning.' },
        { title: 'Designer', purpose: 'Designs the system architecture and aesthetics.' },
        { title: 'Engineer', purpose: 'Implements the code.' }
        // Add other roles as needed
    ];
    const highLevelGoal = 'Create a simple TypeScript runtime';

    // 3. Create Agents (Example: Orchestrator and a Designer agent)
    const orchestratorPrompt = "You are an orchestrator..."; // Actual prompt needed
    const orchestrator = new Orchestrator('OrchestratorAgent', 'Orchestrator', 'Generate a plan', 'ollama:llama3', orchestratorPrompt);

    const designerPrompt = "You are a designer..."; // Actual prompt needed
    // Assuming a base Agent class can be instantiated for demonstration
    class MockDesignerAgent extends Agent { 
        protected async preparePrompt(context: ExecutionContext): Promise<string> { return ""; } 
    }
    const designer = new MockDesignerAgent('DesignerAgent', 'Designer', 'Design the UI', 'ollama:llama3', designerPrompt);

    const agents = [orchestrator, designer];

    // 4. Initialize Session
    const sessionId = `session_${Date.now()}`;
    const sessionDir = `./sessions/${sessionId}`;
    const projectRoot = process.cwd();
    const session = new Session(sessionId, agents, 'running', sessionDir, projectRoot);
    session.add_llm(llmConfig.model, llm); // Add the configured LLM to the session

    // 5. Initialize Execution Context with an empty plan
    let initialPlan: Plan = { high_level_goal, reasoning: 'Initial plan', roles: roles, tasks: [] };
    let context = new ExecutionContext(session, initialPlan, 0, 1);

    // 6. Execute the Orchestrator to generate the initial plan
    console.log("\n--- Generating Initial Plan ---");
    const orchestratorOutput = await orchestrator.execute(context);
    const planArtifact = orchestratorOutput.artifact?.files.find(file => file.path === 'plan.json');

    if (planArtifact && planArtifact.content) {
        const newPlan: Plan = JSON.parse(planArtifact.content as string);
        console.log("\n--- New Plan Generated ---");
        console.log(JSON.stringify(newPlan, null, 2));
        
        // Update context with the new plan and reset step index
        context.plan = newPlan;
        context.reset();

        // Now you can proceed to execute tasks based on the plan...
        // Example: Execute the first task
        if (context.plan.tasks.length > 0) {
            const firstTask = context.current_step();
            const assignedAgent = session.agents.find(a => a.name === firstTask.agent);
            if (assignedAgent) {
                console.log(`\n--- Executing Task: ${firstTask.id} (${firstTask.description}) ---"`);
                const taskOutput = await assignedAgent.execute(context);
                console.log(`\n--- Task ${firstTask.id} Output ---`);
                console.log(taskOutput.output);
                // Potentially update context or session based on taskOutput.artifact or taskOutput.team
                context.next(); // Move to the next step
            } else {
                console.error(`Agent '${firstTask.agent}' not found for task '${firstTask.id}'.`);
            }
        }
    } else {
        console.error("Failed to generate plan. No 'plan.json' artifact found.");
    }

    // Clean up session artifacts
    session.cleanup();
}

main().catch(error => {
    console.error("Runtime execution failed:", error);
});

```

## Core Concepts

### Agents

Agents are the primary actors within the runtime. They are instantiated from the `Agent` class (or its subclasses) and possess a `name`, `role`, `goal`, and are configured with a specific LLM `model` and `systemPrompt`. Agents interact with the system by executing tasks, which involves preparing a prompt based on the `ExecutionContext`, interacting with an LLM, and returning a structured `AgentOutput`.

### Plans and Tasks

A `Plan` defines the overall workflow strategy. It includes a `high_level_goal`, `reasoning` behind the plan, a list of `roles` involved, and an ordered sequence of `tasks`. Each `Task` has a unique `id`, a `description` of what needs to be done, the `role` responsible, the specific `agent` assigned, and a list of `requires` (IDs of prerequisite tasks).

### Artifacts

Artifacts represent the outputs generated by agents during task execution. They can be files, data structures, or any other form of output. The `Session` class manages the storage and retrieval of artifacts, typically saving them to the `session_dir`. The `ExecutionContext` provides methods like `record_artifact` to manage these outputs, ensuring they are available for subsequent tasks.

### `AgentOutput` Model

The `AgentOutput` interface defines the structured response format expected from every agent execution. It includes:

*   `output`: A primary string message from the agent.
*   `artifact` (optional): An `Artifact` object containing generated files.
*   `team` (optional): A `Team` object, potentially including updated system prompts for other agents.
*   `reasoning` (optional): An explanation from the agent about how it arrived at its output.

### LLM Integration

The `LLM` abstract class and its concrete implementations (`OpenAIProvider`, `GeminiProvider`, `OllamaProvider`, `MockLLMProvider`) abstract the complexities of interacting with different LLM services. The static `LLM.factory` method allows for easy instantiation of the appropriate LLM provider based on configuration, simplifying LLM management within the runtime.

## API Reference

### `Agent` Class

*   **`constructor(name: string, role: string, goal: string, model: string, systemPrompt: string)`**: Initializes an agent instance.
*   **`execute(context: ExecutionContext): Promise<AgentOutput>`**: The main method to execute a task. It prepares the prompt, interacts with the LLM via the `ExecutionContext`, parses the response, and handles artifact/team updates.
*   **`preparePrompt(context: ExecutionContext): Promise<string>`**: Abstract method to be implemented by subclasses to construct the prompt for the LLM based on the execution context.
*   **`_run(context: ExecutionContext, prompt: string): Promise<string>`**: Internal method for LLM interaction. Handles the actual call to the LLM provider (or simulation).
*   **`parseAgentOutput(response: string): AgentOutput`**: Parses the string response from the LLM into a structured `AgentOutput` object, including validation.
*   **`updateSystemPrompt(newPrompt: string): void`**: Updates the agent's internal system prompt.

### `Session` Class

*   **`constructor(sessionId: string, agents: Agent[], state: string, sessionDir: string, projectRoot: string)`**: Initializes a new session.
*   **`add_llm(modelIdentifier: string, llm: LLM): void`**: Registers an LLM instance with the session.
*   **`get_llm(modelIdentifier: string): LLM | null`**: Retrieves a registered LLM instance.
*   **`add_artifact(name: string, content: Any): void`**: Saves an artifact to the session directory and caches it.
*   **`get_artifact(name: string): Any | null`**: Retrieves an artifact from the session directory or cache.
*   **`list_artifacts(): string[]`**: Lists all artifact filenames in the session directory.
*   **`cleanup(): void`**: Removes the session directory and its contents.
*   **`isDirectory(filePath: string): boolean`**: Checks if a given path is a directory.

### `ExecutionContext` Class

*   **`constructor(session: Session, plan: Plan, stepIndex: number, roundNum: number)`**: Initializes the execution context.
*   **`next(): void`**: Advances the current step index.
*   **`reset(): void`**: Resets the current step index to 0.
*   **`current_step(): Task`**: Returns the `Task` object for the current step index.
*   **`record_artifact(key: string, value: Any, mem: boolean = false): void`**: Records an artifact using the `Session` and optionally stores it in context memory.
*   **`record_initial(key: string, value: Any): void`**: Records initial context items.
*   **`get_context_item(key: string): Any | undefined`**: Retrieves a context item from memory.
*   **`get_all_context_items(): Map<string, ContextItem>`**: Returns all context items.
*   **`get_artifacts_for_step(): Artifact[]`**: Retrieves relevant artifacts for the current step (logic may be simplified).
*   **`get_llm_for_agent(agentModel: string): LLM`**: Gets the appropriate LLM instance for an agent from the session.
*   **`update_agent_prompts(prompts: Prompt[] | undefined): void`**: Updates system prompts for agents based on `Team` updates.

### `custom_types` Module

*   **`File`**: `{ path: string; content: Any; }`
*   **`Artifact`**: `{ task: string; files: File[]; }`
*   **`Role`**: `{ title: string; purpose: string; }`
*   **`Task`**: `{ id: string; description: string; role: string; agent: string; requires: string[]; }`
*   **`Plan`**: `{ high_level_goal: string; reasoning: string; roles: Role[]; tasks: Task[]; }`
*   **`Prompt`**: `{ agent: string; role?: string; system_prompt: string; }`
*   **`Team`**: `{ notes?: string; prompts?: Prompt[]; }`
*   **`AgentOutput`**: `{ output: string; artifact?: Artifact; team?: Team; reasoning?: string; }`
*   **`ContextItem`**: `{ value: Any; timestamp: Date; }`
*   **`LLMProvider`**: `'openai' | 'gemini' | 'ollama' | 'mock'`
*   **`LLMConfig`**: `{ provider: LLMProvider; model: string; apiKey?: string; baseUrl?: string; mockResponse?: string; }`
*   **`AgentMap`**: `Map<string, Agent>`

## Advanced Usage & Tutorials

### Dynamic Planning and Refinement

The `Orchestrator` agent is responsible for generating and potentially refining the `Plan`. To influence this process:

1.  **Enhance the High-Level Goal**: Provide a clear, specific, and actionable high-level goal.
2.  **Modify Orchestrator Prompts**: Adjust the system prompt for the `Orchestrator` agent to guide its planning strategy, task decomposition, and dependency management.
3.  **Provide Initial Context**: Supplying relevant initial artifacts or context items can help the orchestrator create more informed plans.

### LLM Configuration

LLM providers are configured using the `LLMConfig` interface and instantiated via `LLM.factory`. Ensure that API keys and base URLs are correctly set, either directly in the configuration or through environment variables, depending on the provider's requirements. For production, manage API keys securely.

## Contribution Guide

### Running Tests

To run the test suite, ensure you have the necessary development dependencies installed (`npm install -D` or `yarn add --dev`). Then, execute the test command, typically:

```bash
npm test
```

Or if using Jest:

```bash
npx jest
```

### Adding New Agents or LLM Providers

*   **New Agents**: Extend the `Agent` class and implement the `preparePrompt` method. Register the new agent type in the system's main entry point.
*   **New LLM Providers**: Create a new class extending `LLM`, implement the `generate` method, and add the new provider string to the `LLMProvider` type and handle it in the `LLM.factory` method.

## Troubleshooting & FAQ

### How do I handle LLM API errors?

The `LLM` provider implementations include `try...catch` blocks to handle API errors. These errors are logged, and a descriptive error message is thrown. Ensure your API keys and endpoints are correct and that the LLM service is accessible.

### What happens if an agent fails to parse its output?

The `Agent.parseAgentOutput` method includes robust error handling. If parsing fails, it logs the error and the problematic response, then throws an informative error. This prevents corrupted data from propagating through the system.

### How are artifacts managed?

Artifacts are managed by the `Session` class. They are saved to the session directory and can be retrieved using `session.get_artifact(name)`. The `ExecutionContext` provides `record_artifact` to facilitate this process. Ensure artifact names are unique and descriptive.

---

*This documentation is styled using a minimalist design aesthetic. The color palette features deep blue (`#0A2540`) and vibrant teal (`#1ABC9C`), with clean typography using 'Inter' for body text and 'Fira Code' for code. The layout is designed for optimal readability and accessibility, with a clear navigation structure and ample white space.*