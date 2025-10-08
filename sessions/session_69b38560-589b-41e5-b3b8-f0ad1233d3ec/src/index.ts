// src/index.ts

import fs from 'fs-extra';
import path from 'path';
import yaml from 'js-yaml';
import dotenv from 'dotenv';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { transformCode } from './transformer';
import { loadFiles } from './fileLoader';

// Load environment variables from .env file if it exists
dotenv.config();

interface Config {
  inputDir?: string;
  outputDir?: string;
  clean?: boolean;
  verbose?: boolean;
  config?: string;
}

async function main() {
  // Parse command-line arguments, prioritizing --config for config file path
  const argv = await yargs(hideBin(process.argv))
    .option('config', {
      alias: 'c',
      type: 'string',
      description: 'Path to the configuration file',
      default: 'runtime.yaml',
    })
    .option('input-dir', {
      alias: 'i',
      type: 'string',
      description: 'Input directory for source files',
    })
    .option('output-dir', {
      alias: 'o',
      type: 'string',
      description: 'Output directory for transformed files',
    })
    .option('clean', {
      alias: 'cl',
      type: 'boolean',
      description: 'Clean the output directory before transforming',
    })
    .option('verbose', {
      alias: 'v',
      type: 'boolean',
      description: 'Enable verbose logging',
    })
    .help()
    .alias('help', 'h')
    .argv;

  let config: Config = {};
  const resolvedConfigPath = path.resolve(argv.config as string);

  // Load configuration from file if it exists
  if (fs.existsSync(resolvedConfigPath)) {
    try {
      const configFileContent = await fs.readFile(resolvedConfigPath, 'utf-8');
      config = yaml.load(configFileContent) as Config;
      console.log(`Configuration loaded from ${resolvedConfigPath}`);
    } catch (error) {
      console.error(`Error loading configuration file ${resolvedConfigPath}:`, error);
      process.exit(1);
    }
  } else {
    console.warn(`Configuration file not found at ${resolvedConfigPath}. Using command-line arguments or defaults.`);
  }

  // Merge CLI arguments with config file settings (CLI args take precedence)
  const inputDir = argv.inputDir || config.inputDir || 'src';
  const outputDir = argv.outputDir || config.outputDir || 'dist';
  const clean = argv.clean !== undefined ? argv.clean : config.clean || false;
  const verbose = argv.verbose !== undefined ? argv.verbose : config.verbose || false;

  if (verbose) {
    console.log('--- Configuration ---');
    console.log(`Input Directory: ${inputDir}`);
    console.log(`Output Directory: ${outputDir}`);
    console.log(`Clean Output Directory: ${clean}`);
    console.log(`Verbose Logging: ${verbose}`);
    console.log('---------------------');
  }

  // Clean output directory if --clean flag is set
  if (clean) {
    try {
      if (verbose) console.log(`Cleaning output directory: ${outputDir}`);
      await fs.remove(outputDir);
      await fs.ensureDir(outputDir);
      if (verbose) console.log(`Output directory cleaned and created: ${outputDir}`);
    } catch (error) {
      console.error(`Error cleaning output directory ${outputDir}:`, error);
      process.exit(1);
    }
  }

  try {
    const files = await loadFiles(inputDir, verbose);
    if (files.length === 0) {
      console.log('No files found to transform in the input directory.');
      return;
    }

    for (const file of files) {
      if (verbose) console.log(`Transforming file: ${file.path}`);
      try {
        const transformedContent = await transformCode(file.content, file.path);
        // Ensure output path uses .ts extension and maintains relative structure
        const relativePath = path.relative(inputDir, file.path);
        const outputFileName = path.basename(relativePath).replace(/\.(js|jsx|ts|tsx)$/, '.ts');
        const outputPath = path.join(outputDir, path.dirname(relativePath), outputFileName);

        await fs.ensureDir(path.dirname(outputPath));
        await fs.writeFile(outputPath, transformedContent);
        if (verbose) console.log(`Successfully transformed and saved to: ${outputPath}`);
      } catch (error) {
        console.error(`Error transforming file ${file.path}:`, error);
        // Continue to the next file even if one fails, as per improved error handling
      }
    }
    console.log('\nTransformation process finished.');
  } catch (error) {
    console.error('An unexpected error occurred during the transformation process:', error);
    process.exit(1);
  }
}

main();
