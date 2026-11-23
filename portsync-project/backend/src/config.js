import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.DB_PATH || path.resolve(__dirname, '../data/portsync.db'),
  simulateAutoflow: process.env.SIMULATE_AUTOFLOW === 'true',
  frontendPath: path.resolve(__dirname, '../../frontend'),
  geminiApiKey: process.env.GEMINI_API_KEY || ''
};
