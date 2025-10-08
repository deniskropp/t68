import * as logging from 'winston'; // Using Winston for robust logging
import * as fs from 'fs';
import * as path from 'path';

// --- Configuration ---
const LOG_LEVEL = process.env.LOG_LEVEL || "INFO";
const LOG_FILE_DIR = process.env.LOG_FILE_DIR || "logs";
const LOG_FILE_NAME = process.env.LOG_FILE_NAME || "app.log";
const LOG_FILE_PATH = path.join(LOG_FILE_DIR, LOG_FILE_NAME);

// Ensure log directory exists
if (!fs.existsSync(LOG_FILE_DIR)) {
    fs.mkdirSync(LOG_FILE_DIR, { recursive: true });
}

// --- Winston Transports ---
const consoleTransport = new logging.transports.Console({
    level: LOG_LEVEL,
    format: logging.format.combine(
        logging.format.colorize(),
        logging.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        logging.format.printf(({ timestamp, level, message, ...args }) => {
            return `${timestamp} [${level}] ${message} ${args.splat ? args.splat : ''}`;
        })
    )
});

const fileTransport = new logging.transports.File({
    level: LOG_LEVEL,
    filename: LOG_FILE_PATH,
    format: logging.format.combine(
        logging.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        logging.format.json()
    )
});

// --- Logger Instance ---
const logger = logging.createLogger({
    level: LOG_LEVEL,
    transports: [
        consoleTransport,
        fileTransport
    ],
    // If you need JSON Lines format for file logs, you can add another file transport
    // For simplicity, using the same file transport as above.
});

// --- Setup Function ---
export function setupLogging(level: string = LOG_LEVEL): void {
    // Winston logger is already configured, this function can be used to update level dynamically if needed
    // Or to perform initial setup if not done globally.
    logger.level = level;
    console.log(`Logging setup complete. Level set to: ${level}`);
}

// --- Example Usage ---
if (require.main === module) {
    setupLogging();
    logger.info('Logging setup complete.');
    logger.debug('This is a debug message.'); // Won't show if level is INFO
    logger.warn('This is a warning message.');
    logger.error('This is an error message.');
}

export { logger };
