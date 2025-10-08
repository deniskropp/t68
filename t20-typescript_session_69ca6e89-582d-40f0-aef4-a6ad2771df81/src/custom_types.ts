import { z } from 'zod';

// --- Core Types representing Task Agnostic Steps (TAS) ---

/** Represents a single actionable step within a plan. */
export const TaskSchema = z.object({
  id: z.string().describe("Unique ID for the task (e.g., 'T1', 'T2')."),
  description: z.string().describe("Detailed description of what to do for this task."),
  role: z.string().describe("The role responsible for performing this task."),
  agent: z.string().describe("The specific agent assigned to execute this task."),
  requires: z.array(z.string()).default([]).describe("List of task IDs whose outputs are required as prerequisites (e.g., ['T1', 'T2'])."),
});
export type Task = z.infer<typeof TaskSchema>;

/** Represents a file generated or used within the system. */
export const FileSchema = z.object({
  path: z.string().describe("File path or name (e.g., 'src/main.py')."),
  content: z.string().describe("Full content of the file."),
});
export type File = z.infer<typeof FileSchema>;

/** Represents the output artifact of a completed task. */
export const ArtifactSchema = z.object({
  task: z.string().describe("ID of the task that produced this artifact (e.g., 'T1')."),
  files: z.array(FileSchema).default([]).describe("List of files created or modified by the task."),
});
export type Artifact = z.infer<typeof ArtifactSchema>;

/** Defines a role within the system or team. */
export const RoleSchema = z.object({
  title: z.string().describe("Title of the role (e.g., 'Engineer', 'Reviewer')."),
  purpose: z.string().describe("The main purpose and high-level responsibilities of this role."),
});
export type Role = z.infer<typeof RoleSchema>;

/** Represents a system prompt configuration for an agent. */
export const PromptSchema = z.object({
  agent: z.string().describe("Name of the agent this prompt is for. Must match exactly an existing agent."),
  role: z.string().describe("Role context of the agent."),
  systemPrompt: z.string().describe("Full text of the system prompt for this agent."),
});
export type Prompt = z.infer<typeof PromptSchema>;

/** Contains metadata and coordination information for the team, including prompt updates. */
export const TeamSchema = z.object({
  notes: z.string().default('').describe("General notes or feedback about the team's performance or the plan."),
  prompts: z.array(PromptSchema).default([]).describe("A list of new or updated system prompts for agents in the team."),
});
export type Team = z.infer<typeof TeamSchema>;

/** Defines the overall plan for a workflow, including goal, roles, and tasks. */
export const PlanSchema = z.object({
  highLevelGoal: z.string().describe("The main goal this plan is designed to achieve."),
  reasoning: z.string().describe("A brief explanation of the plan's structure and strategy."),
  roles: z.array(RoleSchema).default([]).describe("List of all roles required to execute the plan."),
  tasks: z.array(TaskSchema).default([]).describe("A step-by-step sequence of tasks to be executed in order."),
  team: TeamSchema.nullable().default(null).describe("Optional updates to team configuration or system prompts."),
});
export type Plan = z.infer<typeof PlanSchema>;

/**
 * Represents the structured output returned by an agent after executing a task.
 * Adheres to the JSON output format expected by the runtime.
 */
export const AgentOutputSchema = z.object({
  output: z.string().describe("A summary of the work done. Do not include file contents here; use the 'artifact' field instead."),
  artifact: ArtifactSchema.nullable().default(null).describe("Optional artifact containing files created or modified by the agent."),
  team: TeamSchema.nullable().default(null).describe("Optional updates to team configuration or system prompts."),
  reasoning: z.string().nullable().default(null).describe("Explanation of how the agent arrived at this output."),
}).refine(data => data.output || data.artifact, {
  message: 'Agent output must contain either an "output" message or an "artifact".'
});
export type AgentOutput = z.infer<typeof AgentOutputSchema>;

// --- Example Usage & Schema Generation ---
// This block executes only when the script is run directly
if (require.main === module) {
  // Zod schemas don't have a direct JSON schema generation method like pydantic.
  // Libraries like 'zod-to-json-schema' can be used for this purpose if needed.
  console.log('Zod schemas for custom types have been defined.');
  console.log('To generate JSON schemas, consider using a library like `zod-to-json-schema`.');
}
