import { Orchestrator } from '../../orchestrator';
import { LLM, LLMResponse } from '../../llm';
import { Session } from '../../core';
import { Plan, File, Task, Role } from '../../custom_types';
import { MockProxy, mock } from 'jest-mock-extended';
import { readFileSync } from 'fs';
import path from 'path';

// Mock LLM class
class MockLLM extends LLM {
    private mockResponse: LLMResponse | null;

    constructor(mockResponse: LLMResponse | null = null) {
        super();
        this.mockResponse = mockResponse;
    }

    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction?: string,
        temperature?: number,
        responseMimeType?: string,
        responseSchema?: z.ZodSchema<any>
    ): Promise<any> {
        console.log(`MockLLM called with model: ${modelName}, contents: ${contents.substring(0, 100)}...`);
        if (this.mockResponse) {
            if (responseSchema) {
                return responseSchema.parse(this.mockResponse);
            }
            return this.mockResponse;
        }
        return null;
    }
}

describe('Orchestrator', () => {
    let mockSession: MockProxy<Session>;
    let mockLLMInstance: MockLLM;
    let orchestrator: Orchestrator;
    let mockPlanResponse: Plan;

    const mockAgentSpecs = [
        { name: 'Meta-AI', role: 'Orchestrator', goal: 'Create plans', model: 'gemini-pro', system_prompt: 'You are an orchestrator.' },
        { name: 'Kodax', role: 'Engineer', goal: 'Write code', model: 'gemini-pro', system_prompt: 'You are an engineer.' },
        { name: 'Aurora', role: 'Designer', goal: 'Design UI', model: 'gemini-pro', system_prompt: 'You are a designer.' }
    ];

    const mockRoles: Role[] = [
        { title: 'Orchestrator', purpose: 'Define workflow plan' },
        { title: 'Engineer', purpose: 'Implement designs' },
        { title: 'Designer', purpose: 'Create visual designs' }
    ];

    const mockTasks: Task[] = [
        { id: 'T1', description: 'Analyze input', role: 'Task-Agnostic Step (TAS) extractor', agent: 'GPTASe', requires: [] },
        { id: 'T2', description: 'Design architecture', role: 'Designer', agent: 'Aurora', requires: ['T1'] },
        { id: 'T3', description: 'Implement code', role: 'Engineer', agent: 'Kodax', requires: ['T2'] }
    ];

    beforeEach(() => {
        jest.clearAllMocks();
        mockSession = mock<Session>();
        mockSession.addArtifact.mockReturnThis();

        mockLLMInstance = new MockLLM();
        jest.spyOn(LLM, 'factory').mockReturnValue(mockLLMInstance);

        orchestrator = new Orchestrator('Meta-AI', 'Orchestrator', 'Create plans', 'gemini-pro', 'You are an orchestrator.');
        // Manually set the team for the orchestrator for testing purposes
        orchestrator.team = {
            'Kodax': new Orchestrator('Kodax', 'Engineer', 'Write code', 'gemini-pro', 'You are an engineer.') as any, // Cast to Orchestrator for simplicity, though it's just Agent
            'Aurora': new Orchestrator('Aurora', 'Designer', 'Design UI', 'gemini-pro', 'You are a designer.') as any
        };

        mockPlanResponse = {
            high_level_goal: 'Create TypeScript runtime from Python code',
            reasoning: 'A multi-step process involving analysis, design, implementation, and testing.',
            roles: mockRoles,
            tasks: mockTasks,
            team: undefined // Assuming team updates are not part of this specific plan response
        };

        // Mock reading the planning prompt file
        jest.spyOn(path, 'join').mockReturnValue('/mock/path/prompts/general_planning.txt');
        jest.spyOn(require('fs'), 'readFileSync').mockReturnValue('Mock planning prompt template content: {high_level_goal} {team_description}');
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('constructor', () => {
        it('should initialize agent properties correctly', () => {
            expect(orchestrator.name).toBe('Meta-AI');
            expect(orchestrator.role).toBe('Orchestrator');
            expect(orchestrator.goal).toBe('Create plans');
            expect(orchestrator.model).toBe('gemini-pro');
            expect(orchestrator.systemPrompt).toBe('You are an orchestrator.');
        });
    });

    describe('generatePlan', () => {
        it('should generate a plan using the LLM', async () => {
            mockLLMInstance.generateContent.mockResolvedValue(mockPlanResponse);

            const result = await orchestrator.generatePlan(mockSession, 'Create TypeScript runtime from Python code', []);

            expect(LLM.factory).toHaveBeenCalledWith('gemini-pro');
            expect(mockLLMInstance.generateContent).toHaveBeenCalled();

            // Check that the plan was parsed correctly
            expect(result).toEqual(mockPlanResponse);
            expect(result?.high_level_goal).toBe('Create TypeScript runtime from Python code');
            expect(result?.tasks.length).toBe(3);
        });

        it('should include team description in the prompt', async () => {
            mockLLMInstance.generateContent.mockResolvedValue(mockPlanResponse);
            await orchestrator.generatePlan(mockSession, 'Create TypeScript runtime from Python code', []);

            const prompt = (mockLLMInstance.generateContent as jest.Mock).mock.calls[0][1]; // Get the prompt content
            expect(prompt).toContain('Mock planning prompt template content: Create TypeScript runtime from Python code');
            expect(prompt).toContain('- Name: \'Kodax\'\n  Role: `Engineer`\n  Goal: \"Write code\"');
            expect(prompt).toContain('- Name: \'Aurora\'\n  Role: `Designer`\n  Goal: \"Design UI\"');
        });

        it('should include file contents in the prompt if provided', async () => {
            mockLLMInstance.generateContent.mockResolvedValue(mockPlanResponse);
            const mockFiles: File[] = [
                { path: 'input.py', content: 'print("hello")' },
                { path: 'config.json', content: '{ "setting": true }' }
            ];
            await orchestrator.generatePlan(mockSession, 'Process files', mockFiles);

            const prompt = (mockLLMInstance.generateContent as jest.Mock).mock.calls[0][1];
            expect(prompt).toContain('\n--- File: \'input.py\'\n```\nprint("hello")\n```');
            expect(prompt).toContain('\n--- File: \'config.json\'\n```\n{ "setting": true }\n```');
        });

        it('should handle JSON parsing errors gracefully', async () => {
            const invalidJson = '{ invalid json';
            mockLLMInstance.generateContent.mockResolvedValue(invalidJson);

            const result = await orchestrator.generatePlan(mockSession, 'Invalid Plan Test', []);

            expect(result).toBeNull(); // Expect null if JSON parsing or validation fails
            expect(mockSession.addArtifact).toHaveBeenCalledWith('planning_prompt.txt', expect.any(String));
        });

        it('should return null if LLM returns null', async () => {
            mockLLMInstance.generateContent.mockResolvedValue(null);
            const result = await orchestrator.generatePlan(mockSession, 'Null Response Test', []);
            expect(result).toBeNull();
        });

        it('should handle validation errors from Plan schema', async () => {
            const incompletePlan = { ...mockPlanResponse, tasks: [] }; // Missing required fields
            mockLLMInstance.generateContent.mockResolvedValue(incompletePlan);

            // Mock Plan.model_validate_json to throw a ValidationError
            const validationError = new Error('Validation Error') as any;
            validationError.name = 'ValidationError'; // Simulate Pydantic ValidationError
            jest.spyOn(Plan, 'model_validate_json').mockImplementation(() => {
                throw validationError;
            });

            const result = await orchestrator.generatePlan(mockSession, 'Validation Error Test', []);
            expect(result).toBeNull();
        });
    });
});
