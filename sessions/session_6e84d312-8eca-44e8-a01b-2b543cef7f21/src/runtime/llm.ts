import axios from 'axios';
import { LLMConfig, LLMProvider } from './custom_types';

export abstract class LLM {
    protected provider: LLMProvider;
    protected model: string;

    constructor(provider: LLMProvider, model: string) {
        this.provider = provider;
        this.model = model;
    }

    public abstract generate(prompt: string): Promise<string>;

    public static async factory(config: LLMConfig): Promise<LLM> {
        const { provider, model, apiKey, baseUrl } = config;

        switch (provider) {
            case 'openai':
                if (!apiKey) throw new Error('OpenAI API key is required.');
                return new OpenAIProvider(model, apiKey);
            case 'gemini':
                // Assuming Gemini also uses an API key and potentially a base URL
                if (!apiKey) throw new Error('Gemini API key is required.');
                return new GeminiProvider(model, apiKey, baseUrl);
            case 'ollama':
                // Ollama typically uses a base URL and no API key for local instances
                const ollamaBaseUrl = baseUrl || 'http://localhost:11434';
                return new OllamaProvider(model, ollamaBaseUrl);
            case 'mock':
                // Mock provider needs a mock response defined in config
                if (!config.mockResponse) throw new Error('Mock response is required for mock provider.');
                return new MockLLMProvider(provider, model, config.mockResponse);
            default:
                throw new Error(`Unsupported LLM provider: ${provider}`);
        }
    }
}

export class OpenAIProvider extends LLM {
    private apiKey: string;

    constructor(model: string, apiKey: string) {
        super('openai', model);
        this.apiKey = apiKey;
    }

    public async generate(prompt: string): Promise<string> {
        const endpoint = 'https://api.openai.com/v1/chat/completions';
        try {
            const response = await axios.post(endpoint, {
                model: this.model,
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.7,
            }, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });
            // Ensure the response structure is correctly accessed
            if (response.data && response.data.choices && response.data.choices.length > 0) {
                 // Check if content is defined and not null
                const messageContent = response.data.choices[0].message?.content;
                if (messageContent !== undefined && messageContent !== null) {
                    return messageContent;
                } else {
                    throw new Error('Received empty or null message content from OpenAI API.');
                }
            } else {
                throw new Error('Invalid response structure from OpenAI API.');
            }
        } catch (error: any) {
            console.error(`OpenAI API error: ${error.response?.data || error.message}`);
            throw new Error(`Failed to generate content from OpenAI: ${error.message}`);
        }
    }
}

export class GeminiProvider extends LLM {
    private apiKey: string;
    private baseUrl: string;

    constructor(model: string, apiKey: string, baseUrl?: string) {
        super('gemini', model);
        this.apiKey = apiKey;
        this.baseUrl = baseUrl || 'https://generativelanguage.googleapis.com';
    }

    public async generate(prompt: string): Promise<string> {
        // Placeholder for Gemini API integration
        // The actual endpoint and request structure will depend on the specific Gemini API version
        const endpoint = `${this.baseUrl}/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;
        try {
            const response = await axios.post(endpoint, {
                contents: [{ parts: [{ text: prompt }] }]
            });
            // Parse the response according to Gemini API documentation
            if (response.data && response.data.candidates && response.data.candidates.length > 0) {
                 const candidate = response.data.candidates[0];
                 if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
                    return candidate.content.parts[0].text;
                 } else {
                    throw new Error('Received empty or null content from Gemini API candidate.');
                 }
            } else {
                throw new Error('Invalid response structure from Gemini API.');
            }
        } catch (error: any) {
            console.error(`Gemini API error: ${error.response?.data || error.message}`);
            throw new Error(`Failed to generate content from Gemini: ${error.message}`);
        }
    }
}

export class OllamaProvider extends LLM {
    private baseUrl: string;

    constructor(model: string, baseUrl: string) {
        super('ollama', model);
        this.baseUrl = baseUrl;
    }

    public async generate(prompt: string): Promise<string> {
        const endpoint = `${this.baseUrl}/api/generate`;
        try {
            const response = await axios.post(endpoint, {
                model: this.model,
                prompt: prompt,
                stream: false // Ensure we get a single response
            });
            // Ollama's response structure for non-streaming requests
            if (response.data && response.data.response) {
                return response.data.response;
            } else {
                throw new Error('Invalid response structure from Ollama API.');
            }
        } catch (error: any) {
            console.error(`Ollama API error: ${error.response?.data || error.message}`);
            throw new Error(`Failed to generate content from Ollama: ${error.message}`);
        }
    }
}

export class MockLLMProvider extends LLM {
    private mockResponse: string;

    constructor(provider: LLMProvider, model: string, mockResponse: string) {
        super(provider, model);
        this.mockResponse = mockResponse;
    }

    public async generate(prompt: string): Promise<string> {
        console.log(`MockLLMProvider received prompt: ${prompt.substring(0, 200)}...`);
        // In a real mock, you might parse the prompt and return different responses
        // For now, just return the predefined mock response.
        return this.mockResponse;
    }
}
