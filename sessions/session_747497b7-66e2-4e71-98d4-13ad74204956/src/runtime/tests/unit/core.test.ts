import { ExecutionContextImpl, SessionImpl } from '../../core';
import { Plan, Task, ContextItem, Agent, Artifact } from '../../custom_types';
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

// Mock Agent type for Session initialization
interface MockAgent extends Agent {
    name: string;
    role: string;
    goal: string;
    model: string;
    systemPrompt: string;
}

// Mock concrete Agent implementation
class MockAgentImpl implements MockAgent {
    name: string;
    role: string;
    goal: string;
    model: string;
    systemPrompt: string;
    llm: any;
    team?: Record<string, Agent>;

    constructor(name: string, role: string, goal: string, model: string, systemPrompt: string) {
        this.name = name;
        this.role = role;
        this.goal = goal;
        this.model = model;
        this.systemPrompt = systemPrompt;
        logger.info(`MockAgent instance created: ${this.name}`);
    }
    
    // Mock abstract methods/properties if needed for specific tests
    updateSystemPrompt(newPrompt: string): void { this.systemPrompt = newPrompt; logger.info(`MockAgent ${this.name} prompt updated.`); }
    async executeTask(context: ExecutionContext): Promise<string | null> { return JSON.stringify({ output: 'Mock task execution', reasoning: 'Mock reasoning' }); }
    protected async run(context: ExecutionContext, prompt: string): Promise<string | null> { return JSON.stringify({ output: 'Mock run output', reasoning: 'Mock run reasoning' }); }
}

// Mock Session class for ExecutionContext tests
class MockSession implements ISession {
    addArtifact = jest.fn().mockReturnThis();
    getArtifact = jest.fn().mockReturnValue(null);
    sessionId = 'mock-session-id';
    agents: Agent[] = [];
    sessionDir = '/tmp/mock-sessions/mock-session-id';
    projectRoot = '/mock/project';

    constructor(agents: Agent[] = []) {
        this.agents = agents;
        // Ensure mock directory exists
        fs.mkdirSync(this.sessionDir, { recursive: true });
    }
}

// Mock Task for ExecutionContext tests
const mockTask: Task = {
    id: 'T1',
    description: 'Mock Task Description',
    role: 'Mock Role',
    agent: 'Mock Agent',
    requires: []
};

// Mock Plan for ExecutionContext tests
const mockPlan: Plan = {
    high_level_goal: 'Mock Goal',
    reasoning: 'Mock Reasoning',
    roles: [{ title: 'Mock Role', purpose: 'Mock Purpose' }],
    tasks: [mockTask],
    team: undefined
};

describe('ExecutionContextImpl', () => {
    let mockSession: MockSession;
    let context: ExecutionContextImpl;

    beforeEach(() => {
        // Clear mocks and re-initialize
        jest.clearAllMocks();
        mockSession = new MockSession();
        context = new ExecutionContextImpl(mockSession, mockPlan, 0);
        // Ensure the specific task used by currentStep is correctly set
        context.plan.tasks[0] = mockTask;
    });

    it('should initialize correctly', () => {
        expect(context.session).toBe(mockSession);
        expect(context.plan).toBe(mockPlan);
        expect(context.roundNum).toBe(0);
        expect(context.stepIndex).toBe(0);
        expect(context.items).toEqual({});
    });

    describe('next', () => {
        it('should increment stepIndex', () => {
            context.next();
            expect(context.stepIndex).toBe(1);
        });
    });

    describe('reset', () => {
        it('should reset stepIndex to 0', () => {
            context.stepIndex = 5; // Manually set index
            context.reset();
            expect(context.stepIndex).toBe(0);
        });
    });

    describe('currentStep', () => {
        it('should return the task at the current stepIndex', () => {
            expect(context.currentStep()).toEqual(mockTask);
        });

        it('should throw an error if stepIndex is out of bounds', () => {
            context.stepIndex = 10; // Out of bounds
            expect(() => context.currentStep()).toThrow('Step index 10 is out of bounds');
        });
    });

    describe('recordArtifact', () => {
        it('should call session.addArtifact and optionally store in items', () => {
            const key = 'test_artifact';
            const value = { data: 'some data' };
            context.recordArtifact(key, value, true);

            const expectedArtifactKey = `__0/__step_0_${key}`;
            expect(mockSession.addArtifact).toHaveBeenCalledWith(expectedArtifactKey, value);
            expect(context.items[expectedArtifactKey]).toBeInstanceOf(ContextItemImpl);
            expect(context.items[expectedArtifactKey].name).toBe(expectedArtifactKey);
            expect(context.items[expectedArtifactKey].content).toEqual(value);
            expect(context.items[expectedArtifactKey].step).toEqual(mockTask);
        });

        it('should only call session.addArtifact if mem is false', () => {
            const key = 'test_artifact_no_mem';
            const value = 'plain text';
            context.recordArtifact(key, value, false);

            const expectedArtifactKey = `__0/__step_0_${key}`;
            expect(mockSession.addArtifact).toHaveBeenCalledWith(expectedArtifactKey, value);
            expect(context.items[expectedArtifactKey]).toBeUndefined();
        });
    });

    describe('recordInitial', () => {
        it('should store initial artifact in items with id \'initial\'', () => {
            const key = 'initial_file.txt';
            const value = 'Initial file content';
            context.recordInitial(key, value);

            expect(context.items[key]).toBeInstanceOf(ContextItemImpl);
            expect(context.items[key].name).toBe(key);
            expect(context.items[key].content).toBe(value);
            expect(context.items[key].step.id).toBe('initial');
            expect(context.items[key].step.description).toBe('Initial files provided by the user');
        });
    });
});

describe('SessionImpl', () => {
    let mockAgents: MockAgent[];
    let session: SessionImpl;
    const mockProjectRoot = path.resolve(__dirname, '..', '..', '..', '..'); // Adjust path to project root
    const mockSessionDir = path.join(mockProjectRoot, 'sessions', 'mock-session-id');

    beforeAll(() => {
        // Mock fs.mkdirSync to avoid actual directory creation during tests
        jest.spyOn(fs, 'mkdirSync').mockImplementation(() => '');
        jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {});
        jest.spyOn(fs, 'existsSync').mockReturnValue(true);
        jest.spyOn(fs, 'readFileSync').mockReturnValue('mock file content');
    });

    beforeEach(() => {
        // Create mock agents
        mockAgents = [
            new MockAgentImpl('Agent1', 'Role1', 'Goal1', 'model1', 'Prompt1'),
            new MockAgentImpl('Agent2', 'Role2', 'Goal2', 'model2', 'Prompt2')
        ];
        session = new SessionImpl(mockAgents, mockProjectRoot, 'mock-session-id');
    });

    afterAll(() => {
        jest.restoreAllMocks();
        // Clean up mock directory if it was created
        if (fs.existsSync(path.join(mockProjectRoot, 'sessions'))) {
             fs.rmSync(path.join(mockProjectRoot, 'sessions'), { recursive: true, force: true });
        }
    });

    it('should initialize correctly', () => {
        expect(session.sessionId).toBe('mock-session-id');
        expect(session.agents).toEqual(mockAgents);
        expect(session.projectRoot).toBe(mockProjectRoot);
        expect(session.sessionDir).toBe(mockSessionDir);
        expect(fs.mkdirSync).toHaveBeenCalledWith(mockSessionDir, { recursive: true });
    });

    it('should generate a sessionId if not provided', () => {
        const sessionWithoutId = new SessionImpl([]);
        expect(sessionWithoutId.sessionId).toMatch(/^session_/);
    });

    describe('addArtifact', () => {
        it('should write content to the correct file path', () => {
            const artifactName = 'test.txt';
            const artifactContent = 'Hello, world!';
            session.addArtifact(artifactName, artifactContent);
            const expectedPath = path.join(mockSessionDir, artifactName);
            expect(fs.writeFileSync).toHaveBeenCalledWith(expectedPath, artifactContent, 'utf-8');
            expect(logger.info).toHaveBeenCalledWith(expect.stringContaining(`Artifact '${artifactName}' saved`));
        });

        it('should stringify JSON content before writing', () => {
            const artifactName = 'data.json';
            const artifactContent = { key: 'value', number: 123 };
            session.addArtifact(artifactName, artifactContent);
            const expectedPath = path.join(mockSessionDir, artifactName);
            expect(fs.writeFileSync).toHaveBeenCalledWith(expectedPath, JSON.stringify(artifactContent, null, 4), 'utf-8');
        });

        it('should handle errors during file writing', () => {
            const artifactName = 'error.txt';
            const artifactContent = 'Content';
            // Mock writeFileSync to throw an error
            jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {
                throw new Error('Write error');
            });
            session.addArtifact(artifactName, artifactContent);
            expect(logger.error).toHaveBeenCalledWith(expect.stringContaining(`Error saving artifact '${artifactName}'`));
        });
    });

    describe('getArtifact', () => {
        it('should read content from the correct file path', () => {
            const artifactName = 'read.txt';
            const content = session.getArtifact(artifactName);
            const expectedPath = path.join(mockSessionDir, artifactName);
            expect(fs.readFileSync).toHaveBeenCalledWith(expectedPath, 'utf-8');
            expect(content).toBe('mock file content');
        });

        it('should parse JSON content if filename ends with .json', () => {
            const artifactName = 'data.json';
            const mockJsonContent = '{"key":"value"}';
            fs.readFileSync.mockReturnValue(mockJsonContent);
            const content = session.getArtifact(artifactName);
            expect(JSON.parse).toHaveBeenCalledWith(mockJsonContent);
            expect(content).toBe('mock file content'); // Since readFileSync returns string, and JSON.parse is mocked to return it
        });

        it('should return null if file does not exist', () => {
            fs.existsSync.mockReturnValue(false);
            const content = session.getArtifact('non_existent.txt');
            expect(content).toBeNull();
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining(`Artifact 'non_existent.txt' not found`));
        });

        it('should handle errors during file reading or JSON parsing', () => {
            fs.readFileSync.mockImplementation(() => {
                throw new Error('Read error');
            });
            const content = session.getArtifact('error.txt');
            expect(content).toBeNull();
            expect(logger.error).toHaveBeenCalledWith(expect.stringContaining(`Error retrieving artifact 'error.txt'`));
        });
    });
});
