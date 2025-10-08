# TypeScript Runtime Documentation

This document provides a comprehensive overview of the TypeScript runtime, detailing its architecture, usage, and limitations. The goal is to facilitate the understanding and utilization of the runtime, which is designed to execute workflows based on LLM-generated plans.

## 1. Architecture

The TypeScript runtime is built with a modular and extensible architecture, inspired by the Python version, to manage multi-agent workflows effectively.

### 1.1 Core Components

*   **`System`**: The main entry point and orchestrator of the entire system. It handles configuration, agent instantiation, session management, and workflow execution.
*   **`Session`**: Manages the runtime context for a task, including session ID, artifact storage, and agent management. It ensures that all artifacts are saved in a structured manner within a dedicated session directory.
*   **`ExecutionContext`**: Holds the state and context for a multi-agent workflow, including the current plan, step index, round number, and a collection of artifacts from previous steps.
*   **`Agent`**: Represents an individual agent within the system. It defines the agent's properties (name, role, goal, model, system prompt) and its core `execute_task` method, which interacts with an LLM to perform a specific task.
*   **`Orchestrator`**: A specialized `Agent` responsible for generating the workflow plan. It takes a high-level goal and available agent descriptions to create a structured `Plan`.
*   **`LLM`**: An abstract base class for interacting with Large Language Models. Concrete implementations (e.g., `Gemini`, `Olli`, `Kimi`, `Opi`, `Mistral`) provide specific LLM functionalities.
*   **`Plan`**: A Pydantic model defining the structure of a workflow plan, including a high-level goal, reasoning, roles, and a sequence of tasks.
*   **`Task`**: Represents a single actionable step within a `Plan`, detailing its ID, description, role, assigned agent, and dependencies (required tasks).
*   **`AgentOutput`**: A Pydantic model defining the structured output of an agent, including a plain text `output`, optional `artifact` (files), and optional `team` updates (new prompts).

### 1.2 Python to TypeScript Mapping

The runtime aims to map Python concepts to their TypeScript equivalents, preserving functionality and structure:

*   **Classes**: Python classes like `Agent`, `Session`, `ExecutionContext`, etc., are translated into their TypeScript class counterparts.
*   **Data Structures**: Python's `dataclasses` and type hints are mapped to TypeScript interfaces, classes, and types (e.g., Pydantic models in Python become Pydantic models or interfaces in TypeScript).
*   **Modules**: Python modules are organized into logical TypeScript files (e.g., `runtime/agent.py` becomes `src/runtime/agent.ts`).
*   **LLM Interaction**: The `LLM` abstract base class and its implementations are translated to maintain a consistent interface for LLM calls.
*   **Configuration**: YAML configuration files are parsed and loaded into JavaScript objects.
*   **Artifacts**: The mechanism for storing and retrieving artifacts is maintained, with file I/O operations handled by Node.js `fs` module.

## 2. Usage

### 2.1 Installation

1.  Clone the repository:
    ```bash
    git clone <repository-url>
    cd <repository-name>
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```

### 2.2 Configuration

*   **`runtime.yaml`**: Located in the `config/` directory, this file configures global settings like logging level and default LLM model.
*   **Agent Configurations**: YAML files in the `agents/` directory define individual agents, their roles, goals, and system prompts.
*   **Prompts**: Text files in the `prompts/` directory contain the system prompts for each agent.

### 2.3 Running the System

Use the `node` command to execute the `sysmain.js` script:

```bash
node dist/sysmain.js "<your_high_level_goal>" [options]
```

**Example**: 

```bash
node dist/sysmain.js "Create a TypeScript runtime from Python code" -m gemini-2.5-flash-lite -r 2 --files ./input.py
```

**Options**: 

*   `-p`, `--plan-only`: Generate only the plan without executing tasks.
*   `-r`, `--rounds`: Number of workflow rounds to execute (default: 1).
*   `-f`, `--files`: List of files to be used as input artifacts.
*   `-o`, `--orchestrator`: Name of the orchestrator agent (default: Meta-AI).
*   `-m`, `--model`: Default LLM model to use (default: gemini-2.5-flash-lite).

### 2.4 Development

*   **Building**: Compile TypeScript to JavaScript:
    ```bash
    npm run build
    ```
*   **Testing**: Run the test suite:
    ```bash
    npm test
    ```

## 3. Limitations

*   **LLM Dependency**: The runtime's performance and output quality are heavily dependent on the underlying LLM's capabilities and the quality of prompts.
*   **Error Handling**: While basic error handling is implemented, complex scenarios or unexpected LLM responses might require further refinement.
*   **State Management**: Long-running or highly complex workflows might require more robust state management and persistence mechanisms.
*   **Concurrency**: The current implementation is largely synchronous. For highly parallelizable tasks, asynchronous execution patterns may need to be explored.
*   **Python Feature Parity**: While the goal is to map Python concepts, achieving 100% feature parity for all Python constructs and libraries within the TypeScript runtime can be challenging and may require specific implementations for certain functionalities.
*   **Tool Use/Function Calling**: Advanced LLM features like tool use or function calling might require dedicated implementation within the `LLM` interfaces and agent execution logic.

## 4. Future Improvements

*   Implement more sophisticated error handling and retry mechanisms.
*   Enhance state persistence for long-running workflows.
*   Explore asynchronous patterns for improved performance.
*   Add support for advanced LLM features like function calling.
*   Develop more comprehensive unit and integration tests for edge cases.
*   Provide a more user-friendly interface for configuration and monitoring.
