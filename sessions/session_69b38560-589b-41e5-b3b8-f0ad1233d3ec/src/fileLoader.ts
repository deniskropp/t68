// src/fileLoader.ts

import fs from 'fs-extra';
import path from 'path';
import { glob } from 'glob';

export interface File {
  path: string;
  content: string;
}

export async function loadFiles(inputDir: string, verbose: boolean = false): Promise<File[]> {
  // Define supported extensions for transformation
  const supportedExtensions = ['.js', '.jsx', '.ts', '.tsx', '.json'];
  const files: File[] = [];

  if (verbose) console.log(`Scanning for files in: ${inputDir}`);

  try {
    // Use glob to find all files with supported extensions recursively
    const filePaths = await glob(`${inputDir}/**/*.{${supportedExtensions.map(ext => ext.substring(1)).join(',')}}`, {
      nodir: true,
      ignore: 'node_modules/**',
    });

    if (verbose) {
      console.log(`Found ${filePaths.length} files matching supported extensions.`);
    }

    for (const filePath of filePaths) {
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        files.push({ path: filePath, content });
        if (verbose) {
          console.log(`Loaded: ${filePath}`);
        }
      } catch (error) {
        // Improved error handling: Log error and continue with other files
        console.error(`Error reading file ${filePath}:`, error);
      }
    }
  } catch (error) {
    // Handle errors related to accessing the input directory itself
    console.error(`Failed to access input directory or perform glob search in ${inputDir}:`, error);
    // Rethrow to indicate a critical failure in loading files
    throw new Error(`Could not load files from ${inputDir}. Check directory access and permissions.`);
  }

  if (verbose && files.length === 0) {
      console.log('No files were successfully loaded.');
  }

  return files;
}
