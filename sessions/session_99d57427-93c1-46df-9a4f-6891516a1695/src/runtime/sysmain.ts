import * as argparse from 'argparse';
import * as os from 'os';
import * as path from 'path';
import { setupLogging } from './log';
import { System } from './system';
import { File } from './custom_types';
import { readFile } from './util';

function parseCommandLineArguments(): argparse.Namespace {
    const parser = new argparse.ArgumentParser({
        description: 'Run the TypeScript agent runtime.',
        formatterClass: argparse.ArgumentDefaultsHelpFormatter
    });

    const generalGroup = parser.add_argument_group('General Settings');
    generalGroup.add_argument(['-p', '--plan-only'], { action: 'store_true', help: 'Generate only the plan without executing tasks.' });
    generalGroup.add_argument(['-r', '--rounds'], { type: 'int', default: 1, help: 'The number of rounds to execute the workflow.' });
    generalGroup.add_argument(['-f', '--files'], { nargs: '*', help: 'List of files to be used in the task.', defaultValue: [] });

    const orchestratorGroup = parser.add_argument_group('Orchestrator Settings');
    orchestratorGroup.add_argument(['-o', '--orchestrator'], { type: 'str', help: 'The name of the orchestrator to use.', defaultValue: 'Meta-AI' });
    orchestratorGroup.add_argument(['-m', '--model'], { type: 'str', help: 'Default LLM model to use.', defaultValue: 'gemini-2.5-flash-lite' });

    parser.add_argument('task', { type: 'str', help: 'The initial task for the orchestrator to perform.' });

    const args = parser.parse_args();

    if (args.rounds < 1) {
        parser.error('Number of rounds must be at least 1.');
    }
    if (!args.task) {
        parser.error('The task argument is required.');
    }

    return args;
}

function setupApplicationLogging(logLevel: string = "INFO"): void {
    try {
        setupLogging(logLevel);
        console.log(`Logging initialized with level: ${logLevel}`);
    } catch (e: any) {
        console.error(`Invalid log level '${logLevel}': ${e.message}`);
        throw e;
    }
}

async function systemMain(): Promise<void> {
    try {
        // 1. Parse command line arguments
        const args = parseCommandLineArguments();
        // Determine project root - adjust path as necessary for your project structure
        const projectRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../'); 

        // 2. Initial logging setup
        setupApplicationLogging();

        // 3. Convert file paths to File objects
        const fileObjects: File[] = [];
        for (const filePath of args.files) {
            try {
                const content = readFile(filePath);
                if (content.startsWith("Error:")) {
                    console.warn(`Skipping file '${filePath}': ${content}`);
                    continue;
                }
                fileObjects.push({ path: filePath, content: content });
            } catch (e: any) {
                console.error(`Error processing file '${filePath}': ${e.message}`);
            }
        }

        // 4. Instantiate and set up the system
        const system = new System(projectRoot, args.model);
        system.setup(args.orchestrator);

        // 5. Re-configure logging based on loaded config (if any)
        const logLevel = system.config.logging_level || "INFO";
        setupApplicationLogging(logLevel);

        // 6. Start the system's main workflow (generate plan)
        const plan = await system.start(args.task, fileObjects);
        if (args.planOnly) {
            console.log("Plan-only mode: Workflow execution skipped.");
            return;
        }

        // 7. Run the system's main workflow
        await system.run(plan, args.rounds, fileObjects);

    } catch (e: any) {
        console.error(`A critical error occurred: ${e.message}`);
        console.error(e.stack);
        process.exit(1);
    }
}

// Execute the main function
systemMain().catch(error => {
    console.error("Unhandled error in systemMain:", error);
    process.exit(1);
});
