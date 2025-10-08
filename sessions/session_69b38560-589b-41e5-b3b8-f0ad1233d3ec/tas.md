# Task-Agnostic Steps (TAS)

1.  **Understand the System's Purpose:** Comprehend the overall goal of transforming into TypeScript using Node.js and the latest SOTA.
2.  **Identify Core Components:** Recognize the fundamental building blocks of the runtime system, including Agents, Session, ExecutionContext, Orchestrator, and LLM integration.
3.  **Define Data Structures:** Understand the Pydantic models used for structured data exchange (Plan, Task, File, Artifact, Prompt, Team, AgentOutput) which facilitate communication and data management.
4.  **Analyze Agent Lifecycle and Execution:** Grasp how agents are initialized, how they execute tasks, and how they interact with the ExecutionContext and LLM.
5.  **Examine Plan Generation Process:** Understand how the Orchestrator agent creates a workflow plan based on a high-level goal, leveraging team descriptions and potentially input files.
6.  **Understand Artifact Management:** Learn how artifacts (outputs from tasks) are recorded, stored, and retrieved within a Session and ExecutionContext.
7.  **Analyze LLM Integration:** Recognize the abstract LLM class and its role in abstracting different LLM providers and models.
8.  **Understand System Entry Point:** Identify `runtime.sysmain` as the CLI entry point for initiating the system, parsing arguments, and setting up the workflow.
9.  **Analyze Workflow Execution Flow:** Comprehend how the `System.run` method orchestrates the execution of tasks across multiple rounds and steps based on a generated plan.
10. **Understand Prompt Management:** Recognize how system prompts are loaded, updated, and used to guide agent behavior.
11. **Identify Configuration Loading:** Understand how system configurations, including agent specifications and prompts, are loaded from files.
12. **Analyze Logging Setup:** Understand the logging configuration, including different handlers (console, file, JSONL) and formatting options.