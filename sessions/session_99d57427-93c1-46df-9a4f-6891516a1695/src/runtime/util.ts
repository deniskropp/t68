import * as fs from 'fs';
import * as path from 'path';

export function readFile(filePath: string): string {
    try {
        // Resolve the absolute path to handle relative paths correctly
        const absolutePath = path.resolve(filePath);
        console.log(`Reading file: ${absolutePath}`);
        // Use fs.readFileSync for synchronous file reading
        const content = fs.readFileSync(absolutePath, 'utf-8');
        return content;
    } catch (error: any) {
        console.error(`Error reading file ${filePath}: ${error.message}`);
        // Return a specific error message that can be checked by the caller
        return `Error: File not found or could not be read at ${filePath}`;
    }
}
