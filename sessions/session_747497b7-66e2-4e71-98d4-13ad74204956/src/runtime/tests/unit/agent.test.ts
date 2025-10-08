import { Agent, findAgentByRole, findAgentByName } from '../../agent';
import { LLM, LLMResponse } from '../../llm';
import { ExecutionContext, Session } from '../../core';
import { AgentOutput, Plan, Task, File, Role, Team, Prompt } from '../../custom_types';
import { MockProxy, mock } from 'jest-mock-extended';

// Mock LLM class for testing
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
            // Simulate successful parsing and validation if schema is provided
            if (responseSchema) {
                return responseSchema.parse(this.mockResponse);
            }
            return this.mockResponse;
        }
        return null;
    }
}

// Mock concrete Agent implementation for testing
class TestAgent extends Agent {
    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        super(name, role, goal, model, systemPrompt);
        // Override LLM with a mock for testing purposes
        this.llm = new MockLLM();
    }
}

describe('Agent', () => {
    let mockSession: MockProxy<Session>;
    let mockExecutionContext: MockProxy<ExecutionContext>;
    let mockLLMInstance: MockLLM;
    let testAgent: TestAgent;
    let mockPlan: Plan;
    let mockTask: Task;

    beforeEach(() => {
        // Reset mocks before each test
        mockSession = mock<Session>();
        mockSession.addArtifact.mockReturnThis();
        mockExecutionContext = mock<ExecutionContext>();
        mockExecutionContext.session = mockSession;

        mockPlan = {
            high_level_goal: 'Test Goal',
            reasoning: 'Test Reasoning',
            roles: [{ title: 'Tester', purpose: 'To test agents' }],
            tasks: [
                { id: 'T1', description: 'Initial Task', role: 'User', agent: 'User', requires: [] },
                { id: 'T2', description: 'Sub Task', role: 'Tester', agent: 'TestAgent', requires: ['T1'] }
            ],
            team: undefined
        };
        mockExecutionContext.plan = mockPlan;
        mockTask = mockPlan.tasks[1]; // The task the agent will execute
        mockExecutionContext.currentStep.mockReturnValue(mockTask);

        // Mock LLM response
        const mockAgentOutput: AgentOutput = {
            output: 'Task executed successfully.',
            artifact: {
                task: 'T2',
                files: [{ path: 'output.txt', content: 'Test output content' }]
            },
            team: undefined,
            reasoning: 'Test reasoning for completion.'
        };
        mockLLMInstance = new MockLLM(mockAgentOutput);

        // Mock the LLM.factory to return our mock instance
        jest.spyOn(LLM, 'factory').mockReturnValue(mockLLMInstance);

        testAgent = new TestAgent(
            'TestAgent',
            'Tester',
            'Test Goal',
            'test-model',
            'This is a test system prompt.'
        );

        // Mock context items for artifact retrieval
        mockExecutionContext.items = {
            'initial': {
                name: 'initial',
                content: 'Initial input',
                step: mockPlan.tasks[0]
            }
        };
        mockExecutionContext.recordArtifact.mockReturnThis();
        mockExecutionContext.recordInitial.mockReturnThis();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('constructor', () => {
        it('should initialize agent properties correctly', () => {
            expect(testAgent.name).toBe('TestAgent');
            expect(testAgent.role).toBe('Tester');
            expect(testAgent.goal).toBe('Test Goal');
            expect(testAgent.model).toBe('test-model');
            expect(testAgent.systemPrompt).toBe('This is a test system prompt.');
        });

        it('should create an LLM instance using the factory', () => {
            expect(LLM.factory).toHaveBeenCalledWith('test-model');
            expect(testAgent.llm).toBeInstanceOf(MockLLM);
        });
    });

    describe('updateSystemPrompt', () => {
        it('should update the system prompt', () => {
            const newPrompt = 'A new, improved system prompt.';
            testAgent.updateSystemPrompt(newPrompt);
            expect(testAgent.systemPrompt).toBe(newPrompt);
        });
    });

    describe('executeTask', () => {
        it('should call run with the correct prompt and record artifacts', async () => {
            // Mock the run method to prevent actual LLM calls in this test
            const runSpy = jest.spyOn(testAgent as any, 'run').mockResolvedValue(JSON.stringify({
                output: 'Mocked run output',
                artifact: undefined,
                team: undefined,
                reasoning: 'Mocked reasoning'
            }));

            await testAgent.executeTask(mockExecutionContext);

            // Verify that the system prompt was recorded
            expect(mockExecutionContext.recordArtifact).toHaveBeenCalledWith('TestAgent_prompt.txt', testAgent.systemPrompt);

            // Verify that the 'run' method was called with the constructed prompt
            const expectedPrompt = expect.stringContaining(`Your specific sub-task is: '${mockTask.description}'`);
            expect(runSpy).toHaveBeenCalledWith(mockExecutionContext, expectedPrompt);
        });

        it('should handle tasks with no required artifacts', async () => {
            const runSpy = jest.spyOn(testAgent as any, 'run').mockResolvedValue(JSON.stringify({
                output: 'Task without requirements done.',
                reasoning: 'No requirements needed.'
            }));
            mockPlan.tasks[0].requires = []; // Ensure the first task has no requirements
            mockExecutionContext.currentStep.mockReturnValue(mockPlan.tasks[0]);

            await testAgent.executeTask(mockExecutionContext);

            expect(runSpy).toHaveBeenCalled();
            // The prompt should not contain the 'Please use the following outputs...' section
            const calledPrompt = runSpy.mock.calls[0][1];
            expect(calledPrompt).not.toContain('Please use the following outputs from the other agents as your input:');
        });

        it('should correctly include multiple required artifacts', async () => {
            const runSpy = jest.spyOn(testAgent as any, 'run').mockResolvedValue(JSON.stringify({
                output: 'Task with multiple requirements done.',
                reasoning: 'Requirements met.'
            }));

            // Add more mock artifacts to the context
            const mockArtifact1 = { name: 'artifact1', content: 'Content 1', step: { id: 'T1', description: 'Desc1', role: 'Role1', agent: 'Agent1', requires: [] } };
            const mockArtifact2 = { name: 'artifact2', content: 'Content 2', step: { id: 'T3', description: 'Desc3', role: 'Role3', agent: 'Agent3', requires: [] } };
            mockExecutionContext.items = {
                'initial': mockExecutionContext.items['initial'], // Keep initial
                '__1/__step_1_artifact1': mockArtifact1,
                '__1/__step_2_artifact2': mockArtifact2
            };
            mockTask.requires = ['T1', 'T3']; // Update task requirements

            await testAgent.executeTask(mockExecutionContext);

            expect(runSpy).toHaveBeenCalled();
            const calledPrompt = runSpy.mock.calls[0][1];
            expect(calledPrompt).toContain('--- Artifact \'artifact1\' from (Role1) in [T1]:\nContent 1');
            expect(calledPrompt).toContain('--- Artifact \'artifact2\' from (Role3) in [T3]:\nContent 2');
        });
    });

    describe('run', () => {
        it('should call LLM.generateContent and process the response', async () => {
            // Ensure the run method uses the mock LLM instance
            jest.spyOn(LLM, 'factory').mockReturnValue(mockLLMInstance);

            const result = await (testAgent as any).run(mockExecutionContext, 'Test prompt');

            // Verify LLM.generateContent was called correctly
            expect(mockLLMInstance.generateContent).toHaveBeenCalledWith(
                'test-model',
                'Test prompt',
                testAgent.systemPrompt,
                0.7,
                'application/json',
                AgentOutput.schema()
            );

            // Verify the response was processed and artifacts were added
            expect(mockSession.addArtifact).toHaveBeenCalledWith(
                'output.txt', 'Test output content'
            );
            // Verify the full AgentOutput JSON was returned
            expect(result).toBe(JSON.stringify(mockLLMInstance.mockResponse));
        });

        it('should handle null response from LLM', async () => {
            // Create a mock LLM that returns null
            const nullResponseLLM = new MockLLM(null);
            jest.spyOn(LLM, 'factory').mockReturnValue(nullResponseLLM);

            const result = await (testAgent as any).run(mockExecutionContext, 'Test prompt');

            expect(result).toBeNull();
            expect(mockSession.addArtifact).not.toHaveBeenCalled();
        });

        it('should handle errors during LLM generation', async () => {
            // Mock LLM.generateContent to throw an error
            const error = new Error('LLM generation failed');
            jest.spyOn(mockLLMInstance, 'generateContent').mockRejectedValue(error);

            // Expect the error to be thrown and caught
            await expect((testAgent as any).run(mockExecutionContext, 'Test prompt')).rejects.toThrow(error);
            expect(mockSession.addArtifact).not.toHaveBeenCalled();
        });
    });
});

describe('findAgentByRole', () => {
    const mockAgents = [
        new TestAgent('Agent1', 'Role1', 'Goal1', 'model1', 'Prompt1'),
        new TestAgent('Agent2', 'Role2', 'Goal2', 'model2', 'Prompt2'),
        new TestAgent('Agent3', 'Role1', 'Goal3', 'model3', 'Prompt3')
    ];

    it('should return the agent with the matching role', () => {
        const foundAgent = findAgentByRole(mockAgents, 'Role2');
        expect(foundAgent).toBeDefined();
        expect(foundAgent?.name).toBe('Agent2');
    });

    it('should return the first agent found if multiple have the same role', () => {
        const foundAgent = findAgentByRole(mockAgents, 'Role1');
        expect(foundAgent).toBeDefined();
        expect(foundAgent?.name).toBe('Agent1');
    });

    it('should return undefined if no agent with the role is found', () => {
        const foundAgent = findAgentByRole(mockAgents, 'NonExistentRole');
        expect(foundAgent).toBeUndefined();
    });
});

describe('findAgentByName', () => {
    const mockAgents = [
        new TestAgent('Agent1', 'Role1', 'Goal1', 'model1', 'Prompt1'),
        new TestAgent('Agent2', 'Role2', 'Goal2', 'model2', 'Prompt2'),
        new TestAgent('Agent3', 'Role1', 'Goal3', 'model3', 'Prompt3')
    ];

    it('should return the agent with the matching name (case-insensitive)', () => {
        const foundAgent = findAgentByName(mockAgents, 'agent2');
        expect(foundAgent).toBeDefined();
        expect(foundAgent?.name).toBe('Agent2');
    });

    it('should return the first agent found if multiple have the same name (though names should be unique)', () => {
        // This case assumes names are unique, but tests the find behavior
        const foundAgent = findAgentByName(mockAgents, 'Agent1');
        expect(foundAgent).toBeDefined();
        expect(foundAgent?.name).toBe('Agent1');
    });

    it('should return undefined if no agent with the name is found', () => {
        const foundAgent = findAgentByName(mockAgents, 'NonExistentAgent');
        expect(foundAgent).toBeUndefined();
    });
});
