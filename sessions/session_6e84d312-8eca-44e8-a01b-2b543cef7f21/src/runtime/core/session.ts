import fs from 'fs';
import path from 'path';
import { Agent } from '../agent';
import { Any, Artifact, File, Prompt, Team, AgentOutput } from '../custom_types';
import { LLM } from '../llm';

export class Session {
    public session_id: string;
    public agents: Agent[];
    public state: string;
    public session_dir: string;
    public project_root: string;
    private artifacts: Map<string, Any> = new Map();
    private llm_map: Map<string, LLM> = new Map();

    constructor(session_id: string, agents: Agent[], state: string, session_dir: string, project_root: string) {
        this.session_id = session_id;
        this.agents = agents;
        this.state = state;
        this.session_dir = session_dir;
        this.project_root = project_root;

        // Ensure session directory exists
        if (!fs.existsSync(this.session_dir)) {
            fs.mkdirSync(this.session_dir, { recursive: true });
        }
    }

    public add_llm(model_identifier: string, llm: LLM): void {
        this.llm_map.set(model_identifier, llm);
    }

    public get_llm(model_identifier: string): LLM | null {
        return this.llm_map.get(model_identifier) || null;
    }

    public add_artifact(name: string, content: Any): void {
        this.artifacts.set(name, content);
        const filePath = path.join(this.session_dir, name);
        const dir = path.dirname(filePath);

        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        try {
            let dataToWrite: string;
            if (typeof content === 'object' && content !== null) {
                dataToWrite = JSON.stringify(content, null, 2);
                // Ensure file extension is .json if it's an object, unless already specified
                if (!name.endsWith('.json')) {
                    filePath = filePath.replace(/(\.[^.]*)?$/, '.json');
                }
            } else {
                dataToWrite = String(content);
            }
            fs.writeFileSync(filePath, dataToWrite, 'utf-8');
            console.log(`Artifact '${name}' saved to ${filePath}`);
        } catch (error: any) {
            console.error(`Error saving artifact '${name}' to ${filePath}: ${error.message}`);
            // Depending on requirements, you might want to re-throw or handle this differently
        }
    }

    public get_artifact(name: string): Any | null {
        if (this.artifacts.has(name)) {
            return this.artifacts.get(name);
        }

        const filePath = path.join(this.session_dir, name);
        try {
            if (fs.existsSync(filePath)) {
                const content = fs.readFileSync(filePath, 'utf-8');
                // Attempt to parse as JSON if the file extension suggests it
                if (filePath.endsWith('.json')) {
                    try {
                        const parsedContent = JSON.parse(content);
                        this.artifacts.set(name, parsedContent); // Cache parsed content
                        return parsedContent;
                    } catch (e) {
                        console.warn(`Could not parse ${filePath} as JSON, returning raw string.`);
                        this.artifacts.set(name, content); // Cache raw content
                        return content;
                    }
                } else {
                    this.artifacts.set(name, content); // Cache raw content
                    return content;
                }
            }
        } catch (error: any) {
            console.error(`Error reading artifact '${name}' from ${filePath}: ${error.message}`);
        }
        return null;
    }

    public list_artifacts(): string[] {
        try {
            return fs.readdirSync(this.session_dir);
        } catch (error: any) {
            console.error(`Error listing artifacts in ${this.session_dir}: ${error.message}`);
            return [];
        }
    }

    public cleanup(): void {
        console.log(`Cleaning up session directory: ${this.session_dir}`);
        try {
            // Use fs.rmSync for recursive deletion (Node.js v14.14.0+)
            if (fs.existsSync(this.session_dir)) {
                fs.rmSync(this.session_dir, { recursive: true, force: true });
                console.log(`Session directory ${this.session_dir} removed.`);
            }
        } catch (error: any) {
            console.error(`Error during session cleanup for ${this.session_dir}: ${error.message}`);
        }
    }

    public isDirectory(filePath: string): boolean {
        try {
            const stats = fs.statSync(filePath);
            return stats.isDirectory();
        } catch (error: any) {
            // If the path doesn't exist, it's not a directory
            console.error(`Error checking if path is directory ${filePath}: ${error.message}`);
            return false;
        }
    }
}
