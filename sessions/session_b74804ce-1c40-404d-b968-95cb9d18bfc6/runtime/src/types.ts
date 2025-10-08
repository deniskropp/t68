// Type definitions for the TypeScript runtime

// Represents a single module within the runtime
export interface RuntimeModule {
    name: string;
    // Optional: Initialization logic for the module
    load?: () => Promise<void>;
    // Required: Execution logic for the module
    execute: () => Promise<any>;
}

// Defines the core runtime environment and its capabilities
export interface RuntimeEnvironment {
    // A map to store registered modules, keyed by their name
    modules: Map<string, RuntimeModule>;
    // Method to register a new module with the runtime
    registerModule: (module: RuntimeModule) => void;
    // Method to load all registered modules (e.g., perform initialization)
    loadModules: () => Promise<void>;
    // Method to start the primary execution flow of the runtime
    run: () => Promise<void>;
}

// Placeholder for potential configuration types
export interface RuntimeConfig {
    // Example: Path to a configuration file
    configPath?: string;
    // Example: Logging level
    logLevel?: 'debug' | 'info' | 'warn' | 'error';
}
