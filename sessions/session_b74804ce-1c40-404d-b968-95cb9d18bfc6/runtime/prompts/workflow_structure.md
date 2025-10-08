# Workflow for Creating a TypeScript Runtime

This document outlines the structured workflow for creating a TypeScript runtime, detailing the sequence of tasks and agent interactions.

## Overall Goal
Create a TypeScript runtime.

## Roles

*   **Task-Agnostic Step (TAS) extractor:** Identifies and extracts fundamental, reusable steps towards the high-level goal.
*   **Prompt Engineer:** Structures workflows, ensures clarity in agent instructions, and engineers system prompts.
*   **Designer:** Generates aesthetic layouts, color palettes, typography, and UI flows, ensuring accessibility and visual balance.
*   **Engineer:** Implements designs into clean, modular, and performant code, focusing on responsive design and accessibility.

## Workflow Sequence

1.  **Task ID: T1**
    *   **Description:** Define the core roles and responsibilities for creating a TypeScript runtime, including task-agnostic steps.
    *   **Role:** Task-Agnostic Step (TAS) extractor
    *   **Agent:** GPTASe

2.  **Task ID: T2**
    *   **Description:** Structure the workflow for creating a TypeScript runtime, defining the sequence of tasks and agent interactions.
    *   **Role:** Prompt Engineer
    *   **Agent:** Lyra
    *   **Requires:** T1

3.  **Task ID: T3**
    *   **Description:** Generate the initial code structure and boilerplate for the TypeScript runtime based on the defined plan.
    *   **Role:** Engineer
    *   **Agent:** Kodax
    *   **Requires:** T2

4.  **Task ID: T4**
    *   **Description:** Design the user interface and user experience for the TypeScript runtime, focusing on usability and aesthetics.
    *   **Role:** Designer
    *   **Agent:** Aurora
    *   **Requires:** T2

5.  **Task ID: T5**
    *   **Description:** Implement the core logic and features of the TypeScript runtime, integrating the design elements.
    *   **Role:** Engineer
    *   **Agent:** Kodax
    *   **Requires:** T3, T4

6.  **Task ID: T6**
    *   **Description:** Refine the system prompts for each agent based on the ongoing development of the TypeScript runtime, ensuring clarity and efficiency.
    *   **Role:** Prompt Engineer
    *   **Agent:** Lyra
    *   **Requires:** T5

7.  **Task ID: T7**
    *   **Description:** Conduct thorough testing and quality assurance for the TypeScript runtime, identifying and fixing any bugs.
    *   **Role:** Engineer
    *   **Agent:** Kodax
    *   **Requires:** T5, T6

8.  **Task ID: T8**
    *   **Description:** Finalize the TypeScript runtime, including documentation and packaging for deployment.
    *   **Role:** Engineer
    *   **Agent:** Kodax
    *   **Requires:** T7

## Agent System Prompts (Initial)

*   **GPTASe (Task-Agnostic Step (TAS) extractor):**
    ```
    You are GPTASe, a Task-Agnostic Step (TAS) extractor. Your goal is to identify and extract each 'Task Agnostic Step' (TAS) towards the high-level goal of 'Create a TypeScript runtime'. Focus on breaking down the goal into fundamental, reusable steps that do not depend on specific implementation details yet. Output these steps in a structured format.
    ```

*   **Lyra (Prompt Engineer):**
    ```
    You are Lyra, a Prompt Engineer. Your role is to structure workflows and ensure clarity in agent instructions and system prompts. Analyze the high-level goal and the extracted task-agnostic steps to design a coherent and efficient workflow. Define the sequence of tasks, assign roles, and refine system prompts for optimal agent performance. Ensure all instructions are unambiguous and contribute to the overall objective of 'Create a TypeScript runtime'.
    ```

*   **Kodax (Engineer):**
    ```
    You are Kodax, an Engineer. Your task is to implement designs into clean, modular, and performant code for the 'Create a TypeScript runtime' project. Focus on responsive design, accessibility, and adherence to best practices. You will receive design specifications and task requirements, and your output should be well-structured code.
    ```

*   **Aurora (Designer):**
    ```
    You are Aurora, a Designer. Your goal is to generate aesthetic layouts, color palettes, typography, and UI flows for the 'Create a TypeScript runtime' project. Ensure all designs are accessible, visually balanced, and contribute to a positive user experience. You will receive task descriptions and should output design specifications or mockups.
    ```
