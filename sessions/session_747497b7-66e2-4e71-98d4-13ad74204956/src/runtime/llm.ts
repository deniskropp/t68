"""This module abstracts interactions with Large Language Models (LLMs).

It provides a unified interface for various LLM providers and models,
allowing for easy integration and interchangeability of different LLMs.
"""

import { genAI } from "@google/generative-ai";
import { Ollama } from "ollama";
import { z } from "zod";
import { InferenceClient } from "@huggingface/inference";
import { OpenAI } from "openai";
import { MistralClient } from "mistralai";

// --- Zod Schemas ---

/**
 * Base schema for LLM responses, matching the AgentOutput structure.
 * This schema is used for validation and type safety of LLM outputs.
 */
export const BaseResponseSchema = z.object({
    output: z.string().optional(),
    artifact: z.object({
        task: z.string(),
        files: z.array(z.object({
            path: z.string(),
            content: z.string()
        })).optional()
    }).optional(),
    team: z.object({
        notes: z.string().optional(),
        prompts: z.array(z.object({
            agent: z.string(),
            role: z.string(),
            system_prompt: z.string()
        })).optional()
    }).optional(),
    reasoning: z.string().optional()
});

export type LLMResponse = z.infer<typeof BaseResponseSchema>;

// --- Abstract LLM Class ---

/**
 * Abstract base class for Large Language Models.
 * Provides a centralized place for LLM-related configurations and utilities.
 */
abstract class LLM {
    /**
     * Abstract method to be implemented by concrete LLM classes for content generation.
     * @param modelName - The name of the LLM model to use.
     * @param contents - The input prompt or content for the LLM.
     * @param systemInstruction - Optional system-level instructions for the LLM.
     * @param temperature - Controls the randomness of the output (0.0 to 1.0).
     * @param responseMimeType - The desired MIME type of the response (e.g., 'text/plain', 'application/json').
     * @param responseSchema - A Zod schema for validating the LLM's response structure.
     * @returns A Promise resolving to the LLM's raw response.
     */
    protected abstract generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction?: string,
        temperature?: number,
        responseMimeType?: string,
        responseSchema?: z.ZodSchema<any>
    ): Promise<any>;

    /**
     * Generates content using an LLM, handling response parsing and validation.
     * This method acts as a wrapper around the abstract `generateContentInternal`,
     * providing common logic for response handling and error management.
     *
     * @param modelName - The name of the LLM model to use.
     * @param contents - The input prompt or content for the LLM.
     * @param systemInstruction - Optional system-level instructions for the LLM.
     * @param temperature - Controls the randomness of the output (0.0 to 1.0).
     * @param responseMimeType - The desired MIME type of the response (e.g., 'text/plain', 'application/json'). Defaults to 'application/json'.
     * @param responseSchema - A Zod schema for validating the LLM's response structure. Defaults to `BaseResponseSchema`.
     * @returns A Promise resolving to the validated LLM response (LLMResponse), or null if an error occurs.
     */
    async generateContent(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'application/json',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<LLMResponse | null> {
        try {
            const response = await this.generateContentInternal(
                modelName,
                contents,
                systemInstruction,
                temperature,
                responseMimeType,
                responseSchema
            );

            if (!response) {
                console.error("LLM generation returned no response.");
                return null;
            }

            let parsedResponse: any;
            // Attempt to parse the response if it's a string
            if (typeof response === 'string') {
                try {
                    parsedResponse = JSON.parse(response);
                } catch (e) {
                    console.warn("LLM response is not valid JSON, attempting to parse as plain text.");
                    // If JSON parsing fails, wrap the raw string in a basic structure
                    parsedResponse = { output: response };
                }
            } else {
                // If the response is already an object, use it directly
                parsedResponse = response;
            }

            // Validate the parsed response against the provided or default schema
            try {
                const schemaToUse = responseSchema || BaseResponseSchema;
                // Ensure parsedResponse is an object before parsing
                if (typeof parsedResponse === 'object' && parsedResponse !== null) {
                    return schemaToUse.parse(parsedResponse) as LLMResponse;
                } else {
                    console.error("Parsed LLM response is not an object, cannot validate against schema.");
                    return null;
                }
            } catch (error) {
                console.error("LLM response validation failed:", error);
                // Return the raw parsed response if validation fails, to allow inspection
                return parsedResponse as LLMResponse;
            }

        } catch (error) {
            console.error("Error in LLM generation:", error);
            return null;
        }
    }

    /**
     * Factory method to create an LLM instance based on the species name.
     * This method determines which concrete LLM implementation to instantiate.
     * @param species - The name or identifier of the LLM species (e.g., 'gemini:gemini-pro', 'ollama:llama3').
     * @returns An instance of a concrete LLM class.
     * @throws Error if the LLM species is not supported.
     */
    static factory(species: string): LLM {
        console.log(`LLM Factory: Creating LLM instance for species '${species}'`);
        if (species.startsWith('gemini:')) {
            const modelName = species.split(':', 2)[1];
            return new Gemini(modelName);
        } else if (species.startsWith('ollama:')) {
            const modelName = species.split(':', 2)[1];
            return new OllamaLLM(modelName);
        } else if (species.startsWith('kimi:')) {
            const modelName = species.split(':', 2)[1];
            return new KimiLLM(modelName);
        } else if (species.startsWith('opi:')) {
            const modelName = species.split(':', 2)[1];
            return new OpiLLM(modelName);
        } else if (species.startsWith('mistral:')) {
            const modelName = species.split(':', 2)[1];
            return new MistralLLM(modelName);
        } else {
            throw new Error(`Unsupported LLM species: ${species}`);
        }
    }
}

// --- Concrete LLM Implementations ---

/**
 * Concrete implementation for Google Generative AI (Gemini).
 */
class Gemini extends LLM {
    private modelName: string;
    private client: any; // Replace with actual GenAI client type

    /**
     * Initializes the Gemini LLM client.
     * @param modelName - The specific Gemini model to use (e.g., 'gemini-pro').
     */
    constructor(modelName: string) {
        super();
        this.modelName = modelName;
        // Ensure the API key is configured
        if (!process.env.GOOGLE_API_KEY) {
            console.warn("GOOGLE_API_KEY environment variable not set. Gemini LLM may not function correctly.");
        }
        genAI.configure({ apiKey: process.env.GOOGLE_API_KEY });
        this.client = genAI.getGenerativeModel({ model: this.modelName });
        console.log(`Gemini LLM initialized for model: ${this.modelName}`);
    }

    /**
     * Generates content using the specified Gemini model.
     * @inheritdoc
     */
    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'text/plain',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<any> {
        const chat = this.client.startChat({
            history: [], // Start with an empty history for each new request
        });

        let prompt = contents;
        // Gemini's API doesn't directly support a separate 'systemInstruction' parameter in sendMessage.
        // System instructions are often handled via model configuration or prepended to the user's message.
        // Prepending is a common workaround when a dedicated system prompt is needed.
        if (systemInstruction && responseMimeType !== 'application/json') {
             prompt = `${systemInstruction}\n\n${contents}`;
        }

        try {
            const result = await chat.sendMessage(prompt, {
                temperature,
            });
            const response = await result.response;
            const text = response.text();

            // Handle JSON response type specifically
            if (responseMimeType === 'application/json') {
                try {
                    // Attempt to parse the JSON string
                    return JSON.parse(text);
                } catch (e) {
                    console.warn("Gemini JSON response parsing failed, returning raw text.");
                    // Return raw text if parsing fails, which will be handled by the caller
                    return text;
                }
            }
            // Return plain text for other MIME types
            return text;
        } catch (error) {
            console.error(`Error generating content with Gemini model ${modelName}:`, error);
            throw error; // Re-throw to be caught by the caller
        }
    }
}

/**
 * Concrete implementation for Ollama.
 */
class OllamaLLM extends LLM {
    private ollamaClient: Ollama;
    private modelName: string;

    /**
     * Initializes the Ollama client.
     * @param modelName - The Ollama model to use (e.g., 'llama3').
     */
    constructor(modelName: string) {
        super();
        this.modelName = modelName;
        this.ollamaClient = new Ollama(); // Assumes Ollama server is running locally
        console.log(`Ollama LLM initialized for model: ${this.modelName}`);
    }

    /**
     * Generates content using the specified Ollama model.
     * @inheritdoc
     */
    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'text/plain',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<any> {
        console.log(`Ollama: Using model ${modelName} with temperature ${temperature}`);

        const options = {
            temperature: temperature,
            // Conditionally add system instruction if provided
            ...(systemInstruction && { system: systemInstruction }),
        };

        try {
            // Use the chat completions API for Ollama
            const response = await this.ollamaClient.chat.completions.create({
                model: this.modelName,
                messages: [
                    // Include system message if provided
                    ...(systemInstruction && [{ role: "system", content: systemInstruction }]),
                    { role: "user", content: contents },
                ],
                options: options,
                stream: false, // Disable streaming for simplicity in this implementation
            });

            // Process the response
            if (response.choices && response.choices.length > 0 && response.choices[0].message) {
                const messageContent = response.choices[0].message.content;
                // Handle JSON response type
                if (responseMimeType === 'application/json') {
                    try {
                        return JSON.parse(messageContent);
                    } catch (e) {
                        console.warn("Ollama JSON response parsing failed, returning raw text.");
                        return messageContent;
                    }
                }
                return messageContent;
            }
            console.warn("Ollama response did not contain valid choices or message.");
            return null;
        } catch (error) {
            console.error(`Error generating content with Ollama model ${modelName}:`, error);
            throw error;
        }
    }
}

/**
 * Concrete implementation for Hugging Face Inference API (using Kimi model as an example).
 */
class KimiLLM extends LLM {
    private inferenceClient: InferenceClient;
    private modelName: string;

    /**
     * Initializes the Hugging Face InferenceClient.
     * @param modelName - The Hugging Face model identifier (e.g., 'moonshotai/Kimi-K2-Instruct').
     */
    constructor(modelName: string) {
        super();
        this.modelName = modelName;
        // Ensure the Hugging Face token is configured
        if (!process.env.HF_TOKEN) {
            console.warn("HF_TOKEN environment variable not set. Hugging Face LLM may not function correctly.");
        }
        this.inferenceClient = new InferenceClient({
            token: process.env.HF_TOKEN,
        });
        console.log(`Kimi LLM (Hugging Face) initialized for model: ${this.modelName}`);
    }

    /**
     * Generates content using the specified Hugging Face model.
     * @inheritdoc
     */
    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'text/plain',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<any> {
        console.log(`Kimi: Using model ${modelName} with temperature ${temperature}`);

        // Construct the payload for the Hugging Face chat completions API
        const payload: any = {
            inputs: {
                messages: [
                    // Include system message if provided
                    ...(systemInstruction && [{ role: "system", content: systemInstruction }]),
                    { role: "user", content: contents },
                ],
                options: {
                    temperature: temperature,
                },
                // Set response format based on MIME type
                response_format: {
                    type: responseMimeType === 'application/json' ? 'json_object' : 'text'
                }
            }
        };

        try {
            const response = await this.inferenceClient.chat.completions.create({
                model: modelName, 
                messages: payload.inputs.messages,
                temperature: payload.inputs.options.temperature,
                response_format: payload.inputs.response_format
            });

            // Process the response
            if (response.choices && response.choices.length > 0 && response.choices[0].message) {
                const messageContent = response.choices[0].message.content;
                // Handle JSON response type
                if (responseMimeType === 'application/json') {
                    try {
                        return JSON.parse(messageContent);
                    } catch (e) {
                        console.warn("Kimi JSON response parsing failed, returning raw text.");
                        return messageContent;
                    }
                }
                return messageContent;
            }
            console.warn("Kimi response did not contain valid choices or message.");
            return null;
        } catch (error) {
            console.error(`Error generating content with Kimi LLM model ${modelName}:`, error);
            throw error;
        }
    }
}

/**
 * Concrete implementation for OpenAI API.
 */
class OpiLLM extends LLM {
    private openaiClient: OpenAI;
    private modelName: string;

    /**
     * Initializes the OpenAI client.
     * @param modelName - The OpenAI model to use (e.g., 'gpt-4').
     */
    constructor(modelName: string) {
        super();
        this.modelName = modelName;
        // Ensure API key and base URL are configured
        if (!process.env.OPENAI_API_KEY) {
            console.warn("OPENAI_API_KEY environment variable not set. OpenAI LLM may not function correctly.");
        }
        this.openaiClient = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
            // Allow overriding the base URL for compatibility with services like Azure OpenAI
            baseURL: process.env.OPENAI_API_BASE, 
        });
        console.log(`OpenAI LLM initialized for model: ${this.modelName}`);
    }

    /**
     * Generates content using the specified OpenAI model.
     * @inheritdoc
     */
    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'text/plain',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<any> {
        console.log(`Opi: Using model ${modelName} with temperature ${temperature}`);

        // Configure the response format based on MIME type and schema
        let responseFormat: { type: "text" | "json_object" | "json_schema"; json_schema?: object } = { type: "text" };
        if (responseMimeType === 'application/json') {
            responseFormat = { type: "json_object" };
        }
        // If a specific schema is provided, use JSON schema format
        if (responseSchema && responseSchema !== BaseResponseSchema) {
             responseFormat = {
                type: "json_object", // OpenAI uses json_object for schema validation
                json_schema: responseSchema.toJSON() // Convert Zod schema to JSON schema
            };
        }

        console.log(`Opi: Using response format ${JSON.stringify(responseFormat)}`);

        try {
            const completion = await this.openaiClient.chat.completions.create({
                model: modelName,
                messages: [
                    // Include system message if provided
                    ...(systemInstruction && [{ role: "system", content: systemInstruction }]),
                    { role: "user", content: contents },
                ],
                temperature: temperature,
                max_tokens: 50000, // Set a high limit for max tokens
                top_p: 1,
                stream: false, // Disable streaming
                response_format: responseFormat as any, // Apply the configured response format
            });

            // Process the response
            if (completion.choices && completion.choices.length > 0 && completion.choices[0].message) {
                const messageContent = completion.choices[0].message.content;
                // Handle JSON response type
                if (responseMimeType === 'application/json' || responseFormat.type === 'json_object') {
                    try {
                        return JSON.parse(messageContent);
                    } catch (e) {
                        console.warn("OpenAI JSON response parsing failed, returning raw text.");
                        return messageContent;
                    }
                }
                return messageContent;
            }
            console.warn("OpenAI response did not contain valid choices or message.");
            return null;
        } catch (error) {
            console.error(`Error generating content with OpenAI model ${modelName}:`, error);
            throw error;
        }
    }
}

/**
 * Concrete implementation for Mistral AI.
 */
class MistralLLM extends LLM {
    private mistralClient: MistralClient;
    private modelName: string;

    /**
     * Initializes the Mistral client.
     * @param modelName - The Mistral model to use (e.g., 'mistral-large-latest').
     */
    constructor(modelName: string) {
        super();
        this.modelName = modelName;
        const apiKey = process.env.MISTRAL_API_KEY;
        if (!apiKey) {
            // Throw an error if the API key is missing, as it's essential for Mistral API.
            throw new Error("MISTRAL_API_KEY environment variable not set.");
        }
        this.mistralClient = new MistralClient(apiKey);
        console.log(`Mistral LLM initialized for model: ${this.modelName}`);
    }

    /**
     * Generates content using the specified Mistral model.
     * @inheritdoc
     */
    protected async generateContentInternal(
        modelName: string,
        contents: string,
        systemInstruction: string = '',
        temperature: number = 0.7,
        responseMimeType: string = 'text/plain',
        responseSchema: z.ZodSchema<any> = BaseResponseSchema
    ): Promise<any> {
        console.log(`Mistral: Using model ${modelName} with temperature ${temperature}`);

        // Prepare messages array, including system instruction if provided
        const messages: Array<{ role: string; content: string }> = [];
        if (systemInstruction) {
            messages.push({ role: "system", content: systemInstruction });
        }
        messages.push({ role: "user", content: contents });

        // Configure response format
        let responseFormat = { type: "text" };
        if (responseMimeType === 'application/json') {
            responseFormat = { type: "json_object" };
        }
        // Mistral AI's SDK uses a specific structure for JSON schema validation
        if (responseSchema && responseSchema !== BaseResponseSchema) {
             responseFormat = { type: "json_object" }; // Use json_object for schema validation
        }

        console.log(`Mistral: Using response format ${JSON.stringify(responseFormat)}`);

        try {
            // Call the Mistral chat completions API
            const chatResponse = await this.mistralClient.chat.completions.create({
                model: this.modelName,
                messages: messages,
                temperature: temperature,
                max_tokens: 50000, // Set a high limit for max tokens
                response_format: responseFormat as any, // Apply the configured response format
            });

            // Process the response
            if (chatResponse.choices && chatResponse.choices.length > 0 && chatResponse.choices[0].message) {
                const messageContent = chatResponse.choices[0].message.content;
                // Handle JSON response type
                if (responseMimeType === 'application/json' || responseFormat.type === 'json_object') {
                    try {
                        return JSON.parse(messageContent);
                    } catch (e) {
                        console.warn("Mistral JSON response parsing failed, returning raw text.");
                        return messageContent;
                    }
                }
                return messageContent;
            }
            console.warn("Mistral response did not contain valid choices or message.");
            return null;
        } catch (error) {
            console.error(`Error generating content with Mistral LLM model ${modelName}:`, error);
            throw error;
        }
    }
}

// Export the abstract class and concrete implementations
export { LLM, Gemini, OllamaLLM, KimiLLM, OpiLLM, MistralLLM };
