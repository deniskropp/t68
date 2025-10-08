// src/transformer.ts

import path from 'path';
import ts from 'typescript';

// Interface for potential future configuration options
interface TransformerConfig {
  // Example: target module system, JSX factory, etc.
  targetModule?: ts.ModuleKind;
  jsxFactory?: string;
}

/**
 * Transforms code from various source formats (JS, JSX, TS, TSX, JSON) to TypeScript.
 * Leverages the TypeScript compiler API for robust transpilation.
 *
 * @param code The source code content as a string.
 * @param filePath The path of the file being transformed, used to determine file type and options.
 * @param config Optional configuration for the transformer.
 * @returns The transformed TypeScript code as a string.
 */
export async function transformCode(code: string, filePath: string, config?: TransformerConfig): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();

  const compilerOptions: ts.CompilerOptions = {
    // Default options, can be overridden by config or specific file types
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.CommonJS, // Default to CommonJS, adjust as needed
    jsx: ts.JsxEmit.React, // Default JSX emit, adjust based on config/file type
    esModuleInterop: true, // Recommended for better module compatibility
    skipLibCheck: true, // Skip type checking of declaration files
    forceConsistentCasingInFileNames: true, // Ensure consistent file casing
  };

  // Apply configuration if provided
  if (config) {
    if (config.targetModule) compilerOptions.module = config.targetModule;
    if (config.jsxFactory) compilerOptions.jsxFactory = config.jsxFactory;
  }

  // Handle different file types
  switch (ext) {
    case '.js':
    case '.jsx':
      // Transpile JavaScript/JSX to TypeScript/TSX
      // The 'transpileModule' function is efficient for this task.
      const jsTranspileResult = ts.transpileModule(code, {
        compilerOptions: {
          ...compilerOptions,
          jsx: ext === '.jsx' ? compilerOptions.jsx : ts.JsxEmit.None, // Only enable JSX if it's a .jsx file
        },
      });
      return jsTranspileResult.outputText;

    case '.ts':
    case '.tsx':
      // If the file is already TypeScript, return its content directly.
      // Future enhancements could include type checking or formatting here.
      if (verbose) console.log(`File ${filePath} is already TypeScript. Skipping transformation.`);
      return code;

    case '.json':
      // Wrap JSON content in a default export for TypeScript modules.
      // This allows importing JSON files as modules in TypeScript.
      return `export default ${code};
`;

    default:
      // Handle unsupported file types by returning content as-is and logging a warning.
      console.warn(`Unsupported file type: ${ext} for file ${filePath}. Returning content without transformation.`);
      return code;
  }
}
