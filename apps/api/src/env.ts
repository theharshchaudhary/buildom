// Loads apps/api/.env in development. Must be the first import in main.ts so
// config.ts sees the variables. In production, set real environment variables.
import { existsSync } from 'node:fs';
import path from 'node:path';

const file = path.resolve(__dirname, '..', '.env');
if (existsSync(file)) process.loadEnvFile(file);
