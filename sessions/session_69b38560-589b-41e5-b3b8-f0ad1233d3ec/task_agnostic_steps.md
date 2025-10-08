# Task-Agnostic Steps (TAS)

## 1. Understand the High-Level Goal
Recognize the overarching objective of the project, which is to 'Transform into TypeScript using node.js and latest SOTA'.

## 2. Identify Core Runtime Components
Understand the purpose and function of key components such as `Agent`, `Session`, `ExecutionContext`, `Orchestrator`, and `LLM`.

## 3. Comprehend Agent Lifecycle and Execution
Grasp how agents are initialized, how they execute tasks, and how they interact with the system context.

## 4. Understand Planning and Task Structure
Learn about the `Plan` and `Task` objects, including their attributes (ID, description, role, agent, requirements) and how plans are generated and managed.

## 5. Grasp Artifact Management
Understand how artifacts (files, outputs) are generated, recorded, stored, and retrieved within a session.

## 6. Recognize Structured Output Format
Understand the `AgentOutput` model, which defines the expected structure for agent responses, including `output`, `artifact`, `team`, and `reasoning` fields.

## 7. Learn LLM Integration
Understand the abstract `LLM` class and how different LLM providers can be integrated and used via a factory pattern.

## 8. Familiarize with Data Structures
Understand the purpose and structure of custom types like `Role`, `File`, `Artifact`, `Prompt`, and `Team` for data consistency.

## 9. Understand System Initialization and Execution Flow
Learn how the `System` class orchestrates the setup, plan generation, and execution of workflows, including configuration loading and agent instantiation.

## 10. Identify Configuration and Prompt Loading
Understand how system configurations (`runtime.yaml`) and agent prompts are loaded from specified directories.

## 11. Analyze Command-Line Interface
Understand the arguments and functionality provided by the `sysmain.py` script for initiating and running the system.

## 12. Determine Agent Communication and Updates
Understand how agents communicate their outputs and how system prompts can be updated dynamically via the `AgentOutput`'s `team` field.