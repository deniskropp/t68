// Using interfaces to define the structure, similar to Pydantic models

export interface Task {
    id: string;
    description: string;
    role: string;
    agent: string;
    requires: string[];
}

export interface File {
    path: string;
    content: string;
}

export interface Artifact {
    task: string;
    files: File[];
}

export interface Role {
    title: string;
    purpose: string;
}

export interface Prompt {
    agent: string;
    role: string;
    systemPrompt: string;
}

export interface Team {
    notes: string;
    prompts: Prompt[];
}

export interface Plan {
    highLevelGoal: string;
    reasoning: string;
    roles: Role[];
    tasks: Task[];
    team?: Team;
}

export interface AgentOutput {
    output: string;
    artifact?: Artifact;
    team?: Team;
    reasoning?: string;
}

// Exporting interfaces
export {
    Task,
    File,
    Artifact,
    Role,
    Prompt,
    Team,
    Plan,
    AgentOutput
};
