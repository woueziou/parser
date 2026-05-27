import * as path from 'node:path';
import type { ParserConfig } from './types.ts';

const DEFAULT_CONFIG: ParserConfig = {
  sourceDir: path.resolve('files/sabre_asr'),
  outputDir: path.resolve('output/asr'),
  quarantineDir: path.resolve('output/asr/quarantine'),
  stateFile: path.resolve('output/asr/processing-state.json'),
  logLevel: 'info',
  schemaVersion: '1.0.0',
  strictMode: false,
  maxQuarantineRatio: 0.01,
  maxFileSizeBytes: 10 * 1024 * 1024,
};

export function loadConfig(overrides?: Partial<ParserConfig>): ParserConfig {
  const env = {
    sourceDir: process.env.ASR_SOURCE_DIR || undefined,
    outputDir: process.env.ASR_OUTPUT_DIR || undefined,
    quarantineDir: process.env.ASR_QUARANTINE_DIR || undefined,
    stateFile: process.env.ASR_STATE_FILE || undefined,
    logLevel: process.env.ASR_LOG_LEVEL || undefined,
    schemaVersion: process.env.ASR_SCHEMA_VERSION || undefined,
    strictMode: process.env.ASR_STRICT_MODE ? process.env.ASR_STRICT_MODE === 'true' : undefined,
    maxQuarantineRatio: process.env.ASR_MAX_QUARANTINE_RATIO ? Number(process.env.ASR_MAX_QUARANTINE_RATIO) : undefined,
    maxFileSizeBytes: process.env.ASR_MAX_FILE_SIZE_BYTES ? Number(process.env.ASR_MAX_FILE_SIZE_BYTES) : undefined,
  };

  const fromEnv: Partial<ParserConfig> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) {
      (fromEnv as Record<string, unknown>)[key] = value;
    }
  }

  return { ...DEFAULT_CONFIG, ...fromEnv, ...overrides };
}
