import { System, Agent, Orchestrator, Session, ExecutionContext } from '../src/runtime';
import { Plan, File } from '../src/runtime/custom_types';
import { MockLLM } from '../src/runtime/core';
import * as fs from 'fs';
import * as path from 'path';

// Mock the readFile function to control its behavior during tests
jest.mock('../src/runtime/util', () => ({
    readFile: jest.fn((filePath: string): string => {
        if (filePath.includes('general_planning.txt')) {
            return 'Plan Prompt Template:\nGoal: {high_level_goal}\nTeam:\n{team_description}\nFiles:\n{files}';
        }
        if (filePath.includes('runtime.yaml')) {
            return 'logging_level: DEBUG';
        }
        if (filePath.includes('agent1_instructions.txt')) {
            return 'Agent 1 Instructions';
        }
        if (filePath.includes('agent2_instructions.txt')) {
            return 'Agent 2 Instructions';
        }
        return `Mock content for ${filePath}`;
    })
}));

// Mock the fs module for session directory creation and file operations
jest.mock('fs');
const mockFs = fs as jest.Mocked<typeof fs>;

// Mock the path module
jest.mock('path', () => ({
    ...jest.requireActual('path'),
    join: jest.fn((...args: string[]) => args.join('/')),
    resolve: jest.fn((...args: string[]) => args.join('/'))
}));

describe('TypeScript Runtime Testing', () => {
    let system: System;
    let mockSession: Session;
    let mockOrchestrator: Orchestrator;
    let mockAgent1: Agent;
    let mockAgent2: Agent;

    beforeEach(() => {
        // Reset mocks before each test
        jest.clearAllMocks();

        // Mock fs functions used by Session
        mockFs.existsSync.mockReturnValue(true);
        mockFs.mkdirSync.mockReturnValue(undefined);
        mockFs.readdirSync.mockReturnValue(['agent1.yaml', 'agent2.yaml']);
        mockFs.readFileSync.mockImplementation((filePath: string) => {
            if (filePath.includes('agent1.yaml')) {
                return 'name: Agent1\nrole: Engineer\ngoal: Build the thing\nsystem_prompt: agent1_instructions.txt';
            }
            if (filePath.includes('agent2.yaml')) {
                return 'name: Agent2\nrole: Designer\ngoal: Design the UI\nsystem_prompt: agent2_instructions.txt';
            }
            return 'Mock file content';
        });

        // Initialize System with a mock root directory
        system = new System('./mock_project_root');
        // Manually set up the system for testing purposes, bypassing command line args
        system.setup('OrchestratorAgent'); // Assuming OrchestratorAgent is the name

        // Access the instantiated agents and session for direct manipulation/assertions
        mockSession = system.session!;
        mockOrchestrator = system.orchestrator as Orchestrator;
        mockAgent1 = system.agents.find(a => a.name === 'Agent1') as Agent;
        mockAgent2 = system.agents.find(a => a.name === 'Agent2') as Agent;

        // Ensure LLM is mocked if needed for specific tests
        // For now, MockLLM is used by default and its behavior is logged.
    });

    it('should correctly instantiate agents and orchestrator', () => {
        expect(system).toBeDefined();
        expect(system.agents.length).toBeGreaterThan(0);
        expect(system.orchestrator).toBeDefined();
        expect(mockAgent1.name).toBe('Agent1');
        expect(mockAgent1.role).toBe('Engineer');
        expect(mockAgent2.name).toBe('Agent2');
        expect(mockAgent2.role).toBe('Designer');
        expect(mockOrchestrator.name).toBe('OrchestratorAgent');
        expect(mockOrchestrator.role).toBe('Orchestrator');
    });

    it('should generate a plan using the orchestrator', async () => {
        const highLevelGoal = 'Create a TypeScript runtime from Python code';
        const initialFiles: File[] = [{ path: 'input.py', content: 'print("hello")' }];

        const plan = await system.start(highLevelGoal, initialFiles);

        expect(plan).toBeDefined();
        expect(plan.highLevelGoal).toBe(highLevelGoal);
        expect(plan.tasks.length).toBeGreaterThan(0);
        expect(plan.roles.length).toBeGreaterThan(0);
        // Check if planning prompt was recorded
        expect(mockSession.addArtifact).toHaveBeenCalledWith(expect.stringContaining('planning_prompt.txt'), expect.any(String));
    });

    it('should execute a simple workflow round', async () => {
        const highLevelGoal = 'Test simple workflow';
        const initialFiles: File[] = [];

        // Generate a plan first
        const plan = await system.start(highLevelGoal, initialFiles);

        // Mock the LLM generateContent for the agents during execution
        const mockGenerateContent = jest.spyOn(MockLLM.prototype, 'generateContent');
        // Simulate successful agent responses
        mockGenerateContent.mockImplementation(async (options) => {
            await new Promise(resolve => setTimeout(resolve, 10)); // Simulate delay
            // Based on the prompt, return a mock AgentOutput
            if (options.contents.includes('Agent1 is executing step 1/2: Initial task')) {
                return {
                    output: 'Agent 1 completed its task.',
                    artifact: {
                        task: 'T1',
                        files: [{ path: 'agent1_output.txt', content: 'Result from Agent 1' }]
                    },
                    reasoning: 'Mock reasoning for Agent 1'
                };
            } else if (options.contents.includes('Agent2 is executing step 2/2: Second task')) {
                return {
                    output: 'Agent 2 completed its task.',
                    artifact: {
                        task: 'T2',
                        files: [{ path: 'agent2_output.txt', content: 'Result from Agent 2' }]
                    },
                    reasoning: 'Mock reasoning for Agent 2'
                };
            }
            return { output: 'Default mock response' };
        });

        // Run the system for one round
        await system.run(plan, 1, initialFiles);

        // Assertions
        expect(mockGenerateContent).toHaveBeenCalledTimes(plan.tasks.length);
        // Check if artifacts were recorded for each agent's result
        expect(mockSession.addArtifact).toHaveBeenCalledWith(expect.stringContaining('Agent1_result.txt'), expect.any(String));
        expect(mockSession.addArtifact).toHaveBeenCalledWith(expect.stringContaining('Agent2_result.txt'), expect.any(String));
        // Check if artifacts from agent outputs were added to session
        expect(mockSession.addArtifact).toHaveBeenCalledWith('agent1_output.txt', 'Result from Agent 1');
        expect(mockSession.addArtifact).toHaveBeenCalledWith('agent2_output.txt', 'Result from Agent 2');
    });

    it('should handle agent prompt updates', async () => {
        const highLevelGoal = 'Test prompt update';
        const initialFiles: File[] = [];
        const plan = await system.start(highLevelGoal, initialFiles);

        // Mock LLM to return AgentOutput with updated prompts
        const mockGenerateContent = jest.spyOn(MockLLM.prototype, 'generateContent');
        mockGenerateContent.mockImplementation(async (options) => {
            await new Promise(resolve => setTimeout(resolve, 10));
            if (options.contents.includes('Agent1 is executing step 1/2: Initial task')) {
                return {
                    output: 'Agent 1 did something.',
                    team: {
                        notes: 'Prompt updated',
                        prompts: [
                            { agent: 'Agent2', role: 'Designer', systemPrompt: 'You are now a senior designer.' }
                        ]
                    },
                    reasoning: 'Mock reasoning for Agent 1 with prompt update'
                };
            }
            return { output: 'Default mock response' };
        });

        await system.run(plan, 1, initialFiles);

        // Verify that Agent2's prompt has been updated
        const agent2 = system.agents.find(a => a.name === 'Agent2');
        expect(agent2?.systemPrompt).toBe('You are now a senior designer.');
    });

    it('should handle multiple rounds of execution', async () => {
        const highLevelGoal = 'Test multi-round execution';
        const initialFiles: File[] = [];
        const plan = await system.start(highLevelGoal, initialFiles);

        const mockGenerateContent = jest.spyOn(MockLLM.prototype, 'generateContent');
        let callCount = 0;
        mockGenerateContent.mockImplementation(async (options) => {
            await new Promise(resolve => setTimeout(resolve, 10));
            callCount++;
            return {
                output: `Response for round ${system.session?.roundNum}, step ${callCount}`,
                reasoning: `Mock reasoning for round ${system.session?.roundNum}`
            };
        });

        await system.run(plan, 2, initialFiles); // Run for 2 rounds

        // Each round has 2 tasks, so 4 calls in total
        expect(mockGenerateContent).toHaveBeenCalledTimes(plan.tasks.length * 2);
    });

    it('should correctly record initial files', async () => {
        const highLevelGoal = 'Test initial file recording';
        const initialFiles: File[] = [
            { path: 'config.yaml', content: 'setting: value' },
            { path: 'data.json', content: '{\"key\": \"value\"}' }
        ];
        const plan = await system.start(highLevelGoal, initialFiles);

        // Check if recordInitial was called with the correct artifact
        expect(mockSession.addArtifact).toHaveBeenCalledWith(
            expect.stringContaining('initial_files'), // The key used in recordInitial
            expect.stringContaining(JSON.stringify(new Artifact({ task: 'initial', files: initialFiles }))) // The content recorded
        );
    });

});
