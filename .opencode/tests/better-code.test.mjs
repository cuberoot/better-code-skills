import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SKILLS_DIR = path.join(ROOT, 'skills');

const EXPECTED_SKILL_IDS = [
  'algorithm-research',
  'better-code',
  'contracts',
  'doing',
  'finish-session',
  'upstream-workarounds',
  'writing',
];

/**
 * Create a mock OpenCode V2 plugin context that records skill registrations
 * and session hook callbacks.
 */
function createMockV2Context({ rejectSkillId = null } = {}) {
  const registeredSkills = [];
  const hooks = new Map();
  return {
    registeredSkills,
    hooks,
    ctx: {
      skill: {
        async transform(callback) {
          callback({
            add(skill) {
              if (rejectSkillId && skill.id === rejectSkillId) {
                throw new Error(`rejected ${skill.id}`);
              }
              registeredSkills.push(skill);
            },
          });
        },
      },
      session: {
        async hook(name, callback) {
          hooks.set(name, callback);
        },
      },
    },
  };
}

test('package.json and index.js expose the same OpenCode plugin entrypoint', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'better-code');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.main, '.opencode/plugins/better-code.js');

  const rootMod = await import(new URL('../../index.js', import.meta.url));
  const pluginMod = await import(new URL('../plugins/better-code.js', import.meta.url));

  assert.equal(rootMod.default.id, 'better-code');
  assert.equal(rootMod.default.server, rootMod.BetterCodePlugin);
  assert.equal(typeof rootMod.default.setup, 'function');
  assert.equal(rootMod.default, pluginMod.default);
  assert.equal(rootMod.BetterCodePlugin, pluginMod.BetterCodePlugin);
  assert.equal(rootMod.DOING_CONTEXT, pluginMod.DOING_CONTEXT);
});

test('DOING_CONTEXT matches hooks/doing.cjs additionalContext output', async () => {
  const { DOING_CONTEXT } = await import(new URL('../plugins/better-code.js', import.meta.url));
  const raw = execFileSync(process.execPath, [path.join(ROOT, 'hooks/doing.cjs')], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(raw);
  assert.equal(DOING_CONTEXT, parsed.additionalContext);
});

test('V2 setup registers all seven skills with parsed frontmatter and stripped body', async () => {
  const { default: plugin } = await import(new URL('../plugins/better-code.js', import.meta.url));
  const { ctx, registeredSkills } = createMockV2Context();

  await plugin.setup(ctx);

  const ids = registeredSkills.map((s) => s.id).sort();
  assert.deepEqual(ids, EXPECTED_SKILL_IDS);
  for (const skill of registeredSkills) {
    assert.ok(skill.name.length > 0, `missing name for ${skill.id}`);
    assert.ok(skill.description && skill.description.length > 0, `missing description for ${skill.id}`);
    assert.ok(skill.path.endsWith(path.join(skill.id, 'SKILL.md')), `unexpected path for ${skill.id}`);
    assert.ok(!skill.content.startsWith('---'), `frontmatter not stripped for ${skill.id}`);
  }
});

test('V2 setup isolates single-skill rejection without breaking other skills or hooks', async () => {
  const { default: plugin } = await import(new URL('../plugins/better-code.js', import.meta.url));
  const { ctx, registeredSkills, hooks } = createMockV2Context({ rejectSkillId: 'doing' });

  const originalError = console.error;
  console.error = () => {};
  try {
    await plugin.setup(ctx);
  } finally {
    console.error = originalError;
  }

  const ids = registeredSkills.map((s) => s.id).sort();
  assert.deepEqual(ids, EXPECTED_SKILL_IDS.filter((id) => id !== 'doing'));
  assert.deepEqual([...hooks.keys()].sort(), ['compaction', 'context', 'generate']);
});

test('V2 setup returns quietly when invoked with a V1-shaped or null context', async () => {
  const { default: plugin } = await import(new URL('../plugins/better-code.js', import.meta.url));
  await assert.doesNotReject(() => plugin.setup(null));
  await assert.doesNotReject(() => plugin.setup({}));
  await assert.doesNotReject(() => plugin.setup({ skill: {}, session: {} }));
});

test('V2 session hooks inject DOING_CONTEXT once across context, compaction, and generate', async () => {
  const { default: plugin, DOING_CONTEXT } = await import(
    new URL('../plugins/better-code.js', import.meta.url)
  );
  const { ctx, hooks } = createMockV2Context();
  await plugin.setup(ctx);

  assert.deepEqual([...hooks.keys()].sort(), ['compaction', 'context', 'generate']);

  // Standard turn: prepends once and deduplicates on repeat calls.
  const contextEvent = {
    sessionID: 'ses_1',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Please mention better-code:doing mid-sentence.' }] }],
  };
  await hooks.get('context')(contextEvent);
  assert.equal(contextEvent.messages[0].content.length, 2);
  assert.equal(contextEvent.messages[0].content[0].text, DOING_CONTEXT);

  await hooks.get('context')(contextEvent);
  assert.equal(contextEvent.messages[0].content.length, 2);

  // Compaction with no user message appends a transient user message.
  const compactionEvent = {
    sessionID: 'ses_1',
    messages: [{ role: 'assistant', content: [{ type: 'text', text: 'Summary checkpoint' }] }],
  };
  await hooks.get('compaction')(compactionEvent);
  assert.equal(compactionEvent.messages.length, 2);
  assert.equal(compactionEvent.messages[1].role, 'user');
  assert.equal(compactionEvent.messages[1].content[0].text, DOING_CONTEXT);
});

test('V1 config hook adds skills directory once and skips V2 array config', async () => {
  const { BetterCodePlugin } = await import(new URL('../plugins/better-code.js', import.meta.url));
  const hooks = await BetterCodePlugin({});

  const v1Config = {};
  await hooks.config(v1Config);
  await hooks.config(v1Config);
  assert.deepEqual(v1Config.skills.paths, [SKILLS_DIR]);

  const v2Config = { skills: ['./existing'] };
  await hooks.config(v2Config);
  assert.deepEqual(v2Config.skills, ['./existing']);
});

test('V1 messages transform prepends DOING_CONTEXT once to first user message', async () => {
  const { BetterCodePlugin, DOING_CONTEXT } = await import(
    new URL('../plugins/better-code.js', import.meta.url)
  );
  const hooks = await BetterCodePlugin({});
  const transform = hooks['experimental.chat.messages.transform'];

  const output = {
    messages: [
      {
        info: { role: 'user', sessionID: 'ses_v1' },
        parts: [{ id: 'p1', type: 'text', text: 'Fix the parser' }],
      },
    ],
  };

  await transform({}, output);
  assert.equal(output.messages[0].parts.length, 2);
  assert.equal(output.messages[0].parts[0].text, DOING_CONTEXT);

  await transform({}, output);
  assert.equal(output.messages[0].parts.length, 2);
});
