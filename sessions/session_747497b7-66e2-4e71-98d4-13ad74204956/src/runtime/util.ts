"""This module provides miscellaneous utility functions for the runtime.

It includes helper functions that are used across different modules
but do not belong to a specific component.
"""

import fs from 'fs';
import path from 'path';

/**
 * Reads content from a given file path.
 * @param filePath - The path to the file.
 * @returns The content of the file as a string, or an error message if reading fails.
 */
export function readFile(filePath: string): string {
    try {
        const absolutePath = path.resolve(filePath);
        return fs.readFileSync(absolutePath, 'utf-8');
    } catch (error: any) {
        console.error(`Error reading file ${filePath}: ${error.message}`);
        return `Error: Failed to read file at ${filePath}. ${error.message}`;
    }
}
