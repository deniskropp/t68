// Abstract base class for LLMs
abstract class LLM {
    abstract generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse>;

    static factory(species: string): LLM {
        console.log(`LLM Factory: Creating LLM instance for species '${species}'`);
        // This factory method should return actual LLM implementations based on 'species'
        // For now, it defaults to a MockLLM for all cases.
        if (species === 'Olli') return new Olli();
        if (species === 'Kimi') return new Kimi();
        if (species.startsWith('ollama:')) return new Olli(species.split(':', 1)[1]);
        if (species.startsWith('opi:')) return new Opi(species.split(':', 1)[1]);
        if (species.startsWith('mistral:')) return new Mistral(species.split(':', 1)[1]);
        // Default fallback to Gemini or a generic mock
        return new Gemini(species);
    }
}

export interface LLMGenerateContentOptions {
    modelName: string;
    contents: string;
    systemInstruction?: string;
    temperature?: number;
    responseMimeType?: string;
    responseSchema?: any; // Use a more specific type if possible
}

export interface LLMGenerateContentResponse {
    output: string;
    artifact?: Artifact; // Assuming Artifact type is imported or defined
    team?: Team;       // Assuming Team type is imported or defined
    reasoning?: string;
}

// Mock LLM implementation for demonstration
class MockLLM extends LLM {
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`MockLLM: Generating content for model ${options.modelName} with prompt: ${options.contents.substring(0, 100)}...`);
        await new Promise(resolve => setTimeout(resolve, 50)); // Simulate network delay
        return {
            output: `Mock response for: ${options.modelName}`,
            artifact: {
                task: 'mock-task-id',
                files: [{ path: 'mock/output.txt', content: 'Mock content' }]
            },
            reasoning: 'Mock reasoning.'
        };
    }
}

// --- Placeholder Implementations for other LLMs ---
// These would contain actual API calls in a real implementation.

class Gemini extends LLM {
    constructor(private species: string) { super(); console.log(`Gemini LLM initialized for: ${species}`); }
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`Gemini: Generating content for model ${options.modelName}`);
        await new Promise(resolve => setTimeout(resolve, 50));
        return { output: `Mock Gemini response for ${this.species}`, reasoning: 'Gemini mock reasoning.' };
    }
}

class Olli extends LLM {
     constructor(private species: string = 'Olli') { super(); console.log(`Olli LLM initialized for: ${species}`); }
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`Olli: Generating content for model ${options.modelName}`);
        await new Promise(resolve => setTimeout(resolve, 50));
        return { output: `Mock Olli response for ${this.species}`, reasoning: 'Olli mock reasoning.' };
    }
}

class Kimi extends LLM {
     constructor(private species: string = 'Kimi') { super(); console.log(`Kimi LLM initialized for: ${species}`); }
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`Kimi: Generating content for model ${options.modelName}`);
        await new Promise(resolve => setTimeout(resolve, 50));
        return { output: `Mock Kimi response for ${this.species}`, reasoning: 'Kimi mock reasoning.' };
    }
}

class Opi extends LLM {
     constructor(private species: string = 'Opi') { super(); console.log(`Opi LLM initialized for: ${species}`); }
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`Opi: Generating content for model ${options.modelName}`);
        await new Promise(resolve => setTimeout(resolve, 50));
        return { output: `Mock Opi response for ${this.species}`, reasoning: 'Opi mock reasoning.' };
    }
}

class Mistral extends LLM {
     constructor(private species: string = 'Mistral') { super(); console.log(`Mistral LLM initialized for: ${species}`); }
    async generateContent(options: LLMGenerateContentOptions): Promise<LLMGenerateContentResponse> {
        console.log(`Mistral: Generating content for model ${options.modelName}`);
        await new Promise(resolve => setTimeout(resolve, 50));
        return { output: `Mock Mistral response for ${this.species}`, reasoning: 'Mistral mock reasoning.' };
    }
}

export { LLM, MockLLM, Gemini, Olli, Kimi, Opi, Mistral };
