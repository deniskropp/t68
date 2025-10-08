import { z } from 'zod';
import { TaskSchema, FileSchema, ArtifactSchema, RoleSchema, PromptSchema, TeamSchema, PlanSchema, AgentOutputSchema } from '../../custom_types';

describe('Custom Types Schemas', () => {
    // --- Task Schema Tests ---
    describe('TaskSchema', () => {
        it('should validate a valid Task object', () => {
            const validTask = {
                id: 'T1',
                description: 'Analyze Python code',
                role: 'Task-Agnostic Step (TAS) extractor',
                agent: 'GPTASe',
                requires: []
            };
            expect(TaskSchema.safeParse(validTask).success).toBe(true);
        });

        it('should require id, description, role, and agent', () => {
            const invalidTask = {
                requires: []
            };
            const result = TaskSchema.safeParse(invalidTask);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });

        it('should default requires to an empty array', () => {
            const taskWithoutRequires = {
                id: 'T2',
                description: 'Design TypeScript runtime',
                role: 'Designer',
                agent: 'Aurora'
            };
            const result = TaskSchema.safeParse(taskWithoutRequires);
            expect(result.success).toBe(true);
            expect(result.data.requires).toEqual([]);
        });
    });

    // --- File Schema Tests ---
    describe('FileSchema', () => {
        it('should validate a valid File object', () => {
            const validFile = {
                path: 'src/main.ts',
                content: 'console.log("Hello, World!");'
            };
            expect(FileSchema.safeParse(validFile).success).toBe(true);
        });

        it('should require path and content', () => {
            const invalidFile = {};
            const result = FileSchema.safeParse(invalidFile);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });

    // --- Artifact Schema Tests ---
    describe('ArtifactSchema', () => {
        it('should validate a valid Artifact object with files', () => {
            const validArtifact = {
                task: 'T1',
                files: [
                    { path: 'output.txt', content: 'Analysis complete.' },
                    { path: 'report.md', content: '# Analysis Report' }
                ]
            };
            expect(ArtifactSchema.safeParse(validArtifact).success).toBe(true);
        });

        it('should validate a valid Artifact object without files', () => {
            const validArtifactNoFiles = {
                task: 'T1',
                files: []
            };
            expect(ArtifactSchema.safeParse(validArtifactNoFiles).success).toBe(true);
        });

        it('should require task and files', () => {
            const invalidArtifact = {};
            const result = ArtifactSchema.safeParse(invalidArtifact);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });

    // --- Role Schema Tests ---
    describe('RoleSchema', () => {
        it('should validate a valid Role object', () => {
            const validRole = {
                title: 'Engineer',
                purpose: 'Implement designs into clean, modular, and performant code.'
            };
            expect(RoleSchema.safeParse(validRole).success).toBe(true);
        });

        it('should require title and purpose', () => {
            const invalidRole = {};
            const result = RoleSchema.safeParse(invalidRole);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });

    // --- Prompt Schema Tests ---
    describe('PromptSchema', () => {
        it('should validate a valid Prompt object', () => {
            const validPrompt = {
                agent: 'Kodax',
                role: 'Engineer',
                system_prompt: 'You are Kodax, an Engineer...'
            };
            expect(PromptSchema.safeParse(validPrompt).success).toBe(true);
        });

        it('should require agent, role, and system_prompt', () => {
            const invalidPrompt = {};
            const result = PromptSchema.safeParse(invalidPrompt);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });

    // --- Team Schema Tests ---
    describe('TeamSchema', () => {
        it('should validate a valid Team object with prompts', () => {
            const validTeam = {
                notes: 'General notes about team performance.',
                prompts: [
                    {
                        agent: 'Kodax',
                        role: 'Engineer',
                        system_prompt: 'You are Kodax...'
                    }
                ]
            };
            expect(TeamSchema.safeParse(validTeam).success).toBe(true);
        });

        it('should validate a valid Team object without prompts', () => {
            const validTeamNoPrompts = {
                notes: 'General notes about team performance.'
            };
            expect(TeamSchema.safeParse(validTeamNoPrompts).success).toBe(true);
        });

        it('should require notes (optional) and prompts (optional)', () => {
            // An empty object is valid if notes and prompts are optional
            const validTeamEmpty = {};
            expect(TeamSchema.safeParse(validTeamEmpty).success).toBe(true);
        });
    });

    // --- Plan Schema Tests ---
    describe('PlanSchema', () => {
        const validPlanBase = {
            high_level_goal: 'Create a TypeScript runtime from Python code',
            reasoning: 'The plan involves analyzing Python code, designing the runtime, implementing components, and testing.',
            roles: [
                { title: 'Engineer', purpose: 'Implement designs into code.' }
            ],
            tasks: [
                {
                    id: 'T1',
                    description: 'Analyze Python code',
                    role: 'Task-Agnostic Step (TAS) extractor',
                    agent: 'GPTASe',
                    requires: []
                }
            ]
        };

        it('should validate a valid Plan object with team', () => {
            const validPlan = {
                ...validPlanBase,
                team: {
                    notes: 'Team coordination notes.',
                    prompts: [
                        {
                            agent: 'Kodax',
                            role: 'Engineer',
                            system_prompt: 'You are Kodax...'
                        }
                    ]
                }
            };
            expect(PlanSchema.safeParse(validPlan).success).toBe(true);
        });

        it('should validate a valid Plan object without team', () => {
            expect(PlanSchema.safeParse(validPlanBase).success).toBe(true);
        });

        it('should require high_level_goal, reasoning, roles, and tasks', () => {
            const invalidPlan = {};
            const result = PlanSchema.safeParse(invalidPlan);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });

    // --- AgentOutput Schema Tests ---
    describe('AgentOutputSchema', () => {
        const validBaseOutput = {
            output: 'Task completed successfully.'
        };

        it('should validate a basic AgentOutput object', () => {
            expect(AgentOutputSchema.safeParse(validBaseOutput).success).toBe(true);
        });

        it('should validate AgentOutput with artifact', () => {
            const outputWithArtifact = {
                ...validBaseOutput,
                artifact: {
                    task: 'T1',
                    files: [{ path: 'result.txt', content: 'Some result' }]
                }
            };
            expect(AgentOutputSchema.safeParse(outputWithArtifact).success).toBe(true);
        });

        it('should validate AgentOutput with team updates', () => {
            const outputWithTeam = {
                ...validBaseOutput,
                team: {
                    notes: 'Updated team notes.'
                }
            };
            expect(AgentOutputSchema.safeParse(outputWithTeam).success).toBe(true);
        });

        it('should validate AgentOutput with reasoning', () => {
            const outputWithReasoning = {
                ...validBaseOutput,
                reasoning: 'Executed task based on provided context.'
            };
            expect(AgentOutputSchema.safeParse(outputWithReasoning).success).toBe(true);
        });

        it('should require output', () => {
            const invalidOutput = {};
            const result = AgentOutputSchema.safeParse(invalidOutput);
            expect(result.success).toBe(false);
            expect(result.error.errors.length).toBeGreaterThan(0);
        });
    });
});
