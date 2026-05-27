import * as fs from 'node:fs/promises';
import type { ProcessingState } from './types.ts';

export function createInitialState(): ProcessingState {
  return {
    lastProcessedDate: '',
    processedFiles: 0,
    processedFileHashes: {},
    schemaVersion: '1.0.0',
    lastRunTimestamp: '',
    warnings: [],
  };
}

export async function loadState(stateFilePath: string): Promise<ProcessingState> {
  try {
    const content = await fs.readFile(stateFilePath, 'utf-8');
    const parsed = JSON.parse(content) as ProcessingState;
    return parsed;
  } catch {
    return createInitialState();
  }
}

export async function saveState(stateFilePath: string, state: ProcessingState): Promise<void> {
  await fs.mkdir(stateFilePath.split('/').slice(0, -1).join('/') || '.', { recursive: true });
  await fs.writeFile(stateFilePath, JSON.stringify(state, null, 2));
}

export function computeFileHash(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return hash.toString(16);
}
