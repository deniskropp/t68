import { LLM, Gemini, OllamaLLM, KimiLLM, OpiLLM, MistralLLM, LLMResponse, BaseResponseSchema } from '../../llm';
import { z } from 'zod';

// Mocking external libraries

// Mock Google Generative AI
const mockGeminiGenerateContent = jest.fn();
jest.mock('@google/generative-ai', () => ({
    genAI: {
        configure: jest.fn(),
        getGenerativeModel: jest.fn().mockReturnValue({
            startChat: jest.fn().mockReturnThis(),
            sendMessage: jest.fn().mockResolvedValue({
                response: {
                    text: mockGeminiGenerateContent
                }
            })
        })
    }
}));

// Mock Ollama
const mockOllamaChatCompletionsCreate = jest.fn();
jest.mock('ollama', () => ({
    Ollama: jest.fn().mockImplementation(() => ({
        chat: {
            completions: {
                create: mockOllamaChatCompletionsCreate
            }
        }
    }))
}));

// Mock Hugging Face InferenceClient
const mockHuggingFaceChatCompletionsCreate = jest.fn();
jest.mock('@huggingface/inference', () => ({
    InferenceClient: jest.fn().mockImplementation(() => ({
        chat: {
            completions: {
                create: mockHuggingFaceChatCompletionsCreate
            }
        }
    }))
}));

// Mock OpenAI
const mockOpenAIChatCompletionsCreate = jest.fn();
jest.mock('openai', () => ({
    OpenAI: jest.fn().mockImplementation(() => ({
        chat: {
            completions: {
                create: mockOpenAIChatCompletionsCreate
            }
        }
    }))
}));

// Mock Mistral AI Client
const mockMistralChatCompletionsCreate = jest.fn();
jest.mock('mistralai', () => ({
    MistralClient: jest.fn().mockImplementation(() => ({
        chat: {
            completions: {
                create: mockMistralChatCompletionsCreate
            }
        }
    }))
}));

// --- Test Setup ---

describe('LLM Abstract Class and Factory', () => {
    it('should throw an error for unsupported LLM species', () => {
        expect(() => LLM.factory('unsupported-llm')).toThrow('Unsupported LLM species: unsupported-llm');
    });

    it('should create Gemini instance for gemini: species', () => {
        const llm = LLM.factory('gemini:gemini-pro');
        expect(llm).toBeInstanceOf(Gemini);
    });

    it('should create OllamaLLM instance for ollama: species', () => {
        const llm = LLM.factory('ollama:llama3');
        expect(llm).toBeInstanceOf(OllamaLLM);
    });

    it('should create KimiLLM instance for kimi: species', () => {
        const llm = LLM.factory('kimi:kimi-model');
        expect(llm).toBeInstanceOf(KimiLLM);
    });

    it('should create OpiLLM instance for opi: species', () => {
        const llm = LLM.factory('opi:gpt-4');
        expect(llm).toBeInstanceOf(OpiLLM);
    });

    it('should create MistralLLM instance for mistral: species', () => {
        const llm = LLM.factory('mistral:mistral-large-latest');
        expect(llm).toBeInstanceOf(MistralLLM);
    });
});

describe('Gemini LLM', () => {
    let geminiInstance: Gemini;

    beforeEach(() => {
        // Reset mocks before each test
        jest.clearAllMocks();
        geminiInstance = new Gemini('gemini-pro');
        // Mock environment variables if necessary
        process.env.GOOGLE_API_KEY = 'mock-api-key';
    });

    afterEach(() => {
        delete process.env.GOOGLE_API_KEY;
    });

    it('should initialize correctly', () => {
        expect(geminiInstance).toBeInstanceOf(Gemini);
        expect(geminiInstance.modelName).toBe('gemini-pro');
    });

    it('should generate content and return parsed JSON', async () => {
        const mockResponse = { output: 'Success', reasoning: 'Test' };
        mockGeminiGenerateContent.mockResolvedValue(JSON.stringify(mockResponse));

        const result = await geminiInstance.generateContent(
            'gemini-pro',
            'Test prompt',
            'Test system instruction',
            0.5,
            'application/json',
            BaseResponseSchema
        );

        expect(mockGeminiGenerateContent).toHaveBeenCalled();
        expect(result).toEqual(mockResponse);
    });

    it('should return raw text if JSON parsing fails', async () => {
        const rawText = 'This is not JSON';
        mockGeminiGenerateContent.mockResolvedValue(rawText);

        const result = await geminiInstance.generateContent(
            'gemini-pro',
            'Test prompt',
            'Test system instruction',
            0.5,
            'application/json'
        );

        expect(mockGeminiGenerateContent).toHaveBeenCalled();
        // Expecting the raw text as JSON parsing will fail, and the fallback is to return the text.
        // The main generateContent method wraps this in an object if parsing fails, but here we expect the raw text.
        expect(result).toBe(rawText);
    });

    it('should handle LLM generation errors', async () => {
        const error = new Error('Gemini API error');
        mockGeminiGenerateContent.mockRejectedValue(error);

        await expect(geminiInstance.generateContent('gemini-pro', 'Test prompt')).rejects.toThrow(error);
    });
});

describe('OllamaLLM', () => {
    let ollamaInstance: OllamaLLM;

    beforeEach(() => {
        jest.clearAllMocks();
        ollamaInstance = new OllamaLLM('llama3');
    });

    it('should initialize correctly', () => {
        expect(ollamaInstance).toBeInstanceOf(OllamaLLM);
        expect(ollamaInstance.modelName).toBe('llama3');
    });

    it('should generate content and return parsed JSON', async () => {
        const mockResponse: LLMResponse = { output: 'Ollama success', reasoning: 'Test' };
        mockOllamaChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: JSON.stringify(mockResponse) } }]
        });

        const result = await ollamaInstance.generateContent(
            'llama3',
            'Test prompt',
            'Test system instruction',
            0.8,
            'application/json',
            BaseResponseSchema
        );

        expect(mockOllamaChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toEqual(mockResponse);
    });

    it('should return raw text if JSON parsing fails', async () => {
        const rawText = 'Ollama raw text';
        mockOllamaChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: rawText } }]
        });

        const result = await ollamaInstance.generateContent(
            'llama3',
            'Test prompt',
            'Test system instruction',
            0.8,
            'application/json'
        );

        expect(mockOllamaChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toBe(rawText);
    });

    it('should handle Ollama API errors', async () => {
        const error = new Error('Ollama API error');
        mockOllamaChatCompletionsCreate.mockRejectedValue(error);

        await expect(ollamaInstance.generateContent('llama3', 'Test prompt')).rejects.toThrow(error);
    });
});

describe('KimiLLM', () => {
    let kimiInstance: KimiLLM;

    beforeEach(() => {
        jest.clearAllMocks();
        kimiInstance = new KimiLLM('kimi-model');
        process.env.HF_TOKEN = 'mock-hf-token';
    });

    afterEach(() => {
        delete process.env.HF_TOKEN;
    });

    it('should initialize correctly', () => {
        expect(kimiInstance).toBeInstanceOf(KimiLLM);
        expect(kimiInstance.modelName).toBe('kimi-model');
    });

    it('should generate content and return parsed JSON', async () => {
        const mockResponse: LLMResponse = { output: 'Kimi success', reasoning: 'Test' };
        mockHuggingFaceChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: JSON.stringify(mockResponse) } }]
        });

        const result = await kimiInstance.generateContent(
            'kimi-model',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json',
            BaseResponseSchema
        );

        expect(mockHuggingFaceChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toEqual(mockResponse);
    });

    it('should return raw text if JSON parsing fails', async () => {
        const rawText = 'Kimi raw text';
        mockHuggingFaceChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: rawText } }]
        });

        const result = await kimiInstance.generateContent(
            'kimi-model',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json'
        );

        expect(mockHuggingFaceChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toBe(rawText);
    });

    it('should handle Hugging Face API errors', async () => {
        const error = new Error('Hugging Face API error');
        mockHuggingFaceChatCompletionsCreate.mockRejectedValue(error);

        await expect(kimiInstance.generateContent('kimi-model', 'Test prompt')).rejects.toThrow(error);
    });
});

describe('OpiLLM', () => {
    let opiInstance: OpiLLM;

    beforeEach(() => {
        jest.clearAllMocks();
        opiInstance = new OpiLLM('gpt-4');
        process.env.OPENAI_API_KEY = 'mock-openai-api-key';
        process.env.OPENAI_API_BASE = 'http://mock-api.openai.com/v1';
    });

    afterEach(() => {
        delete process.env.OPENAI_API_KEY;
        delete process.env.OPENAI_API_BASE;
    });

    it('should initialize correctly', () => {
        expect(opiInstance).toBeInstanceOf(OpiLLM);
        expect(opiInstance.modelName).toBe('gpt-4');
    });

    it('should generate content and return parsed JSON', async () => {
        const mockResponse: LLMResponse = { output: 'OpenAI success', reasoning: 'Test' };
        mockOpenAIChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: JSON.stringify(mockResponse) } }]
        });

        const result = await opiInstance.generateContent(
            'gpt-4',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json',
            BaseResponseSchema
        );

        expect(mockOpenAIChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toEqual(mockResponse);
    });

    it('should return raw text if JSON parsing fails', async () => {
        const rawText = 'OpenAI raw text';
        mockOpenAIChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: rawText } }]
        });

        const result = await opiInstance.generateContent(
            'gpt-4',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json'
        );

        expect(mockOpenAIChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toBe(rawText);
    });

    it('should handle OpenAI API errors', async () => {
        const error = new Error('OpenAI API error');
        mockOpenAIChatCompletionsCreate.mockRejectedValue(error);

        await expect(opiInstance.generateContent('gpt-4', 'Test prompt')).rejects.toThrow(error);
    });
});

describe('MistralLLM', () => {
    let mistralInstance: MistralLLM;

    beforeEach(() => {
        jest.clearAllMocks();
        mistralInstance = new MistralLLM('mistral-large-latest');
        process.env.MISTRAL_API_KEY = 'mock-mistral-api-key';
    });

    afterEach(() => {
        delete process.env.MISTRAL_API_KEY;
    });

    it('should initialize correctly', () => {
        expect(mistralInstance).toBeInstanceOf(MistralLLM);
        expect(mistralInstance.modelName).toBe('mistral-large-latest');
    });

    it('should generate content and return parsed JSON', async () => {
        const mockResponse: LLMResponse = { output: 'Mistral success', reasoning: 'Test' };
        mockMistralChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: JSON.stringify(mockResponse) } }]
        });

        const result = await mistralInstance.generateContent(
            'mistral-large-latest',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json',
            BaseResponseSchema
        );

        expect(mockMistralChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toEqual(mockResponse);
    });

    it('should return raw text if JSON parsing fails', async () => {
        const rawText = 'Mistral raw text';
        mockMistralChatCompletionsCreate.mockResolvedValue({
            choices: [{ message: { content: rawText } }]
        });

        const result = await mistralInstance.generateContent(
            'mistral-large-latest',
            'Test prompt',
            'Test system instruction',
            0.7,
            'application/json'
        );

        expect(mockMistralChatCompletionsCreate).toHaveBeenCalled();
        expect(result).toBe(rawText);
    });

    it('should handle Mistral API errors', async () => {
        const error = new Error('Mistral API error');
        mockMistralChatCompletionsCreate.mockRejectedValue(error);

        await expect(mistralInstance.generateContent('mistral-large-latest', 'Test prompt')).rejects.toThrow(error);
    });
});
