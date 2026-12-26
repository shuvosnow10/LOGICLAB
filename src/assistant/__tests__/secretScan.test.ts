import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('secretScan — API key isolation under src/', () => {
  it('no file under src/ references the server Gemini env key or any VITE_ Gemini key variable', () => {
    const srcRoot = path.resolve(__dirname, '../..');
    const files = collectSourceFiles(srcRoot);

    const forbiddenProcessEnvPattern = new RegExp(
      'process\\.env\\.' + 'GEMINI_API_KEY'
    );
    const forbiddenViteGeminiPattern = new RegExp(
      'VITE_[A-Z0-9_]*' + 'GEMINI'
    );
    const forbiddenClientSdkImport = /@google\/genai/;

    const violations: string[] = [];

    for (const filePath of files) {
      const rel = path.relative(srcRoot, filePath).replace(/\\/g, '/');
      const content = fs.readFileSync(filePath, 'utf8');

      if (forbiddenProcessEnvPattern.test(content)) {
        violations.push(`${rel}: references forbidden process.env Gemini key`);
      }
      if (forbiddenViteGeminiPattern.test(content)) {
        violations.push(`${rel}: references forbidden VITE_ Gemini env var`);
      }

      const isServerFile = rel.startsWith('server/') || rel.includes('/__tests__/');
      if (!isServerFile && forbiddenClientSdkImport.test(content)) {
        violations.push(`${rel}: client code must not import @google/genai`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('vite.config.ts does not expose GEMINI_API_KEY in client define', () => {
    const vitePath = path.resolve(__dirname, '../../../vite.config.ts');
    const content = fs.readFileSync(vitePath, 'utf8');
    expect(content).not.toMatch(/define\s*:/);
  });
});
