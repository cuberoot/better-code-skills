import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

/**
 * Create a minimal Pi/OMP extension registration surface that records event handlers.
 */
function createMockPi() {
  const handlers = new Map();
  return {
    handlers,
    pi: {
      on(event, handler) {
        handlers.set(event, handler);
      },
    },
  };
}

test('package.json declares omp and pi extension manifests pointing to .omp/extensions/better-code.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.omp, {
    extensions: ['./.omp/extensions/better-code.js'],
  });
  assert.deepEqual(pkg.pi, {
    extensions: ['./.omp/extensions/better-code.js'],
    skills: ['./skills'],
  });
});

test('OMP extension registers context handler on a minimal surface and matches hooks/doing.cjs', async () => {
  const { default: extension } = await import(new URL('../extensions/better-code.js', import.meta.url));
  assert.equal(typeof extension, 'function');

  const { pi, handlers } = createMockPi();
  extension(pi);
  assert.equal(typeof handlers.get('context'), 'function');

  const expected = JSON.parse(
    execFileSync(process.execPath, [path.join(ROOT, 'hooks/doing.cjs')], { encoding: 'utf8' }),
  ).additionalContext;

  const inputMessages = [
    { role: 'user', content: [{ type: 'text', text: 'Please mention better-code:doing mid-sentence.' }] },
  ];
  const result = await handlers.get('context')({ messages: inputMessages });
  assert.equal(inputMessages.length, 1);
  assert.equal(result.messages.length, 2);
  assert.equal(result.messages[0].role, 'user');
  assert.equal(result.messages[0].content[0].text, expected);

  // Deduplicates when already present.
  const second = await handlers.get('context')({ messages: result.messages });
  assert.equal(second, undefined);
});

test('OMP context handler inserts reminder after leading compactionSummary messages', async () => {
  const { default: extension } = await import(new URL('../extensions/better-code.js', import.meta.url));
  const { pi, handlers } = createMockPi();
  extension(pi);

  const result = await handlers.get('context')({
    messages: [
      { role: 'compactionSummary', content: 'Compacted earlier turns' },
      { role: 'user', content: [{ type: 'text', text: 'Continue work' }] },
    ],
  });

  assert.equal(result.messages.length, 3);
  assert.equal(result.messages[0].role, 'compactionSummary');
  assert.equal(result.messages[1].role, 'user');
  assert.ok(result.messages[1].content[0].text.includes('invoke better-code:doing'));
  assert.equal(result.messages[2].content[0].text, 'Continue work');
});
