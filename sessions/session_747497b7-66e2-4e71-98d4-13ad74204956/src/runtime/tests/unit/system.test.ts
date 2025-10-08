import { System } from '../../system';
import { Agent } from '../../agent';
import { Orchestrator } from '../../orchestrator';
import { Plan, File, Role, Team, Prompt } from '../../custom_types';
import { MockProxy, mock } from 'jest-mock-extended';
import fs from 'fs';
import path from 'path';

// Mock logger
const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
};

// Mock Agent class for testing
class TestAgent extends Agent {
    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        super(name, role, goal, model, systemPrompt);
    }
    // Mock executeTask to avoid actual LLM calls
    async executeTask(context: any): Promise<string | null> { 
        return JSON.stringify({ output: `Mock execution for ${this.name}`, reasoning: 'Mock reasoning' });
    }
}

describe('System', () => {
    let system: System;
    const mockRootDir = '/mock/project';
    const mockDefaultModel = 'gemini-pro';
    let mockConfig: any;
    let mockAgentSpecs: any[];
    let mockPrompts: Record<string, string>;
    let mockPlan: Plan;

    beforeAll(() => {
        // Mock file system operations used in System class
        jest.spyOn(fs, 'readFileSync').mockImplementation((filePath: string) => {
            if (filePath.endsWith('runtime.yaml')) {
                return JSON.stringify(mockConfig);
            }
            if (filePath.endsWith('general_planning.txt')) {
                return 'Mock planning prompt';
            }
            if (filePath.endsWith('Meta-AI_instructions.txt')) {
                return 'Mock prompt for Meta-AI';
            }
            if (filePath.endsWith('Kodax_instructions.txt')) {
                return 'Mock prompt for Kodax';
            }
            if (filePath.endsWith('Aurora_instructions.txt')) {
                return 'Mock prompt for Aurora';
            }
            throw new Error(`Mock readFileSync: Unexpected file path ${filePath}`);
        });
        jest.spyOn(fs, 'readdirSync').mockImplementation((dirPath: string) => {
            if (dirPath.includes('agents')) return ['Meta-AI.yaml', 'Kodax.yaml', 'Aurora.yaml'];
            if (dirPath.includes('prompts')) return ['general_planning.txt', 'Meta-AI_instructions.txt', 'Kodax_instructions.txt', 'Aurora_instructions.txt'];
            return [];
        });
        jest.spyOn(fs, 'existsSync').mockReturnValue(true);
        jest.spyOn(path, 'join').mockImplementation((...args) => args.join('/')); // Simple path join mock
        jest.spyOn(fs, 'mkdirSync').mockImplementation(() => ''); // Mock directory creation
    });

    beforeEach(() => {
        jest.clearAllMocks();

        mockConfig = {
            logging_level: 'DEBUG',
            agents: [
                { name: 'Meta-AI', role: 'Orchestrator', goal: 'Create plans', system_prompt: 'Meta-AI_instructions.txt' },
                { name: 'Kodax', role: 'Engineer', goal: 'Write code', system_prompt: 'Kodax_instructions.txt' },
                { name: 'Aurora', role: 'Designer', goal: 'Design UI', system_prompt: 'Aurora_instructions.txt' }
            ]
        };

        mockAgentSpecs = [
            { name: 'Meta-AI', role: 'Orchestrator', goal: 'Create plans', model: 'gemini-pro', system_prompt_path: '/mock/project/agents/Meta-AI_instructions.txt' },
            { name: 'Kodax', role: 'Engineer', goal: 'Write code', model: 'gemini-pro', system_prompt_path: '/mock/project/agents/Kodax_instructions.txt' },
            { name: 'Aurora', role: 'Designer', goal: 'Design UI', model: 'gemini-pro', system_prompt_path: '/mock/project/agents/Aurora_instructions.txt' }
        ];

        mockPrompts = {
            'general_planning.txt': 'Mock planning prompt content',
            'Meta-AI_instructions.txt': 'Mock system prompt for Meta-AI',
            'Kodax_instructions.txt': 'Mock system prompt for Kodax',
            'Aurora_instructions.txt': 'Mock system prompt for Aurora'
        };

        mockPlan = {
            high_level_goal: 'Create TypeScript runtime',
            reasoning: 'Plan reasoning',
            roles: [{ title: 'Orchestrator', purpose: 'Define plan' }],
            tasks: [{ id: 'T1', description: 'Do task 1', role: 'Engineer', agent: 'Kodax', requires: [] }],
            team: undefined
        };

        // Mock LLM factory to return a mock instance
        const mockLLM = { generateContent: jest.fn().mockResolvedValue(JSON.stringify(mockPlan)) };
        jest.spyOn(LLM, 'factory').mockReturnValue(mockLLM as any);

        system = new System(mockRootDir, mockDefaultModel);
    });

    afterAll(() => {
        jest.restoreAllMocks();
    });

    describe('setup', () => {
        it('should load config, prompts, and instantiate agents', () => {
            system.setup();

            expect(system.config).toEqual(mockConfig);
            expect(system.agents).toHaveLength(3);
            expect(system.orchestrator).toBeInstanceOf(Orchestrator);
            expect(system.orchestrator?.name).toBe('Meta-AI');
            expect(system.session).toBeDefined();
            expect(system.session?.agents).toHaveLength(3);
        });

        it('should throw an error if no agents can be instantiated', () => {
            // Mock agent loading to return empty
            jest.spyOn(fs, 'readdirSync').mockReturnValue([]);
            expect(() => system.setup()).toThrow('No agents could be instantiated.');
        });

        it('should throw an error if orchestrator is not found', () => {
            // Remove orchestrator from mock config
            mockConfig.agents = mockConfig.agents.filter((a: any) => a.role !== 'Orchestrator');
            jest.spyOn(fs, 'readFileSync').mockReturnValue(JSON.stringify(mockConfig));

            expect(() => system.setup()).toThrow("Orchestrator with role 'Orchestrator' not found.");
        });
        
        it('should throw an error if the specified orchestrator name is not found', () => {
            expect(() => system.setup({ orchestrator_name: 'NonExistentOrchestrator' } as any)).toThrow("Orchestrator with name 'NonExistentOrchestrator' not found.");
        });

        it('should set the session directory correctly', () => {
            system.setup();
            expect(system.session?.projectRoot).toBe(mockRootDir);
            expect(system.session?.sessionDir).toBe('/mock/project/sessions/session_'); // Session ID is generated
        });
    });

    describe('start', () => {
        it('should call orchestrator.generatePlan and return the plan', async () => {
            system.setup(); // Ensure system is set up first
            const orchestratorSpy = jest.spyOn(system.orchestrator!, 'generatePlan');
            orchestratorSpy.mockResolvedValue(mockPlan);

            const plan = await system.start('High level goal');

            expect(orchestratorSpy).toHaveBeenCalledWith(system.session, 'High level goal', []);
            expect(plan).toEqual(mockPlan);
        });

        it('should throw an error if the system is not set up before start', () => {
            // Create a new System instance without calling setup
            const systemNotSetup = new System(mockRootDir);
            expect(() => systemNotSetup.start('Goal')).toThrow('System is not set up.');
        });

        it('should throw an error if plan generation fails', async () => {
            system.setup();
            const orchestratorSpy = jest.spyOn(system.orchestrator!, 'generatePlan');
            orchestratorSpy.mockResolvedValue(null);

            await expect(system.start('Goal')).rejects.toThrow('Orchestration failed: Could not generate a valid plan.');
        });
    });

    describe('run', () => {
        it('should execute tasks round by round according to the plan', async () => {
            system.setup();
            // Mock the orchestrator to return a plan
            const orchestratorSpy = jest.spyOn(system.orchestrator!, 'generatePlan').mockResolvedValue(mockPlan);
            
            // Mock agent execution
            const agentExecuteTaskSpy = jest.spyOn(Agent.prototype, 'executeTask');

            await system.run(mockPlan, 1, []);

            expect(orchestratorSpy).toHaveBeenCalledTimes(1);
            expect(agentExecuteTaskSpy).toHaveBeenCalledTimes(mockPlan.tasks.length);
            // Check if the correct agent's executeTask was called for each step
            expect(agentExecuteTaskSpy).toHaveBeenCalledWith(expect.any(Object)); // ExecutionContext
            expect(agentExecuteTaskSpy).toHaveBeenCalledWith(expect.objectContaining({
                currentStep: expect.objectContaining({ agent: 'Kodax' })
            }));
        });

        it('should handle agent prompt updates', async () => {
            system.setup();
            const mockUpdatedPrompt = 'Updated prompt for Kodax';
            const mockAgentOutputWithPromptUpdate: Team = { // Using Team type for mock structure
                notes: 'Some notes',
                prompts: [
                    { agent: 'Kodax', role: 'Engineer', system_prompt: mockUpdatedPrompt }
                ]
            };
            
            // Mock the specific agent's executeTask to return an AgentOutput with prompt update
            const kodaxAgent = system.agents.find(a => a.name === 'Kodax');
            jest.spyOn(kodaxAgent!, 'executeTask').mockResolvedValue(JSON.stringify({
                output: 'Task done with prompt update',
                artifact: undefined,
                team: mockAgentOutputWithPromptUpdate,
                reasoning: 'Prompt updated'
            }));

            await system.run(mockPlan, 1, []);
            
            expect(kodaxAgent?.systemPrompt).toBe(mockUpdatedPrompt);
        });

        it('should throw an error if system is not set up before run', async () => {
            const systemNotSetup = new System(mockRootDir);
            await expect(systemNotSetup.run(mockPlan, 1, [])).rejects.toThrow('System is not set up.');
        });
    });
});
