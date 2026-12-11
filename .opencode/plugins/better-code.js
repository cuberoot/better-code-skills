/**
 * Better Code plugin for OpenCode (dual V1 and V2 compatible).
 *
 * V1: loaded via named export BetterCodePlugin (and default.server).
 * V2: loaded via default export { id, setup }.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.resolve(__dirname, '../../skills');

export const DOING_CONTEXT = [
  'For every task, invoke better-code:doing (or doing) if not already loaded.',
  'Follow its automatic tracking and completion checkpoint rules.',
  'Reconcile silently; report only tracking errors or ambiguity.',
].join('\n');

/**
 * Parse YAML frontmatter and strip it from a Markdown skill document.
 * Time and space: O(n), where n is the character length of content.
 */
function extractAndStripFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { frontmatter: {}, content };

  const frontmatterStr = match[1];
  const body = match[2];
  const frontmatter = {};
  let lastKey = null;

  for (const rawLine of frontmatterStr.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && !/^\s/.test(line)) {
      const key = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      frontmatter[key] = /^(>[+-]?|\|[+-]?)$/.test(value) ? '' : value;
      lastKey = key;
    } else if (lastKey !== null && line.trim() !== '') {
      frontmatter[lastKey] = `${frontmatter[lastKey]} ${line.trim()}`.trim();
    }
  }

  for (const key of Object.keys(frontmatter)) {
    frontmatter[key] = frontmatter[key].replace(/^(["'])([\s\S]*)\1$/, '$2');
  }

  return { frontmatter, content: body };
}

/**
 * Load all directory-based SKILL.md entries from skillsDir.
 * Time and space: O(n), where n is the total byte size of all SKILL.md files.
 */
function loadSkills(skillsDir) {
  const skills = [];
  if (!fs.existsSync(skillsDir)) return skills;

  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const skillPath = path.join(skillsDir, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillPath)) continue;

    const { frontmatter, content } = extractAndStripFrontmatter(
      fs.readFileSync(skillPath, 'utf8'),
    );
    skills.push({
      id: entry.name,
      name: frontmatter.name || entry.name,
      ...(frontmatter.description ? { description: frontmatter.description } : {}),
      path: skillPath,
      content,
    });
  }

  return skills;
}

/**
 * Return true if parts already contains the injected DOING_CONTEXT reminder.
 * Time: O(k), where k is the number of message parts.
 */
function hasDoingContext(parts) {
  return parts.some((part) => part?.type === 'text' && part.text === DOING_CONTEXT);
}

/**
 * Create the OpenCode V1 plugin hooks for Better Code.
 */
export const BetterCodePlugin = async () => {
  return {
    /**
     * Register the skills directory on V1 config objects; skip V2 array configs.
     * Time: O(m), where m is the length of config.skills.paths.
     */
    config: async (config) => {
      if (Array.isArray(config.skills)) return;
      config.skills = config.skills || {};
      config.skills.paths = config.skills.paths || [];
      if (!config.skills.paths.includes(SKILLS_DIR)) {
        config.skills.paths.push(SKILLS_DIR);
      }
    },

    /**
     * Prepend DOING_CONTEXT once to the first user message in a V1 transcript.
     * Time: O(m + k), where m is message count and k is parts in the first user message.
     */
    'experimental.chat.messages.transform': async (_input, output) => {
      if (!output?.messages?.length) return;
      const firstUser = output.messages.find((m) => m.info?.role === 'user');
      if (!firstUser || !firstUser.parts?.length) return;
      if (hasDoingContext(firstUser.parts)) return;

      const ref = firstUser.parts[0];
      firstUser.parts.unshift({ ...ref, type: 'text', text: DOING_CONTEXT });
    },
  };
};

/**
 * Prepend DOING_CONTEXT once to a V2 session request's message list.
 * Time: O(m + k), where m is message count and k is parts in the first user message.
 */
function injectDoingContext(event) {
  try {
    if (!event?.messages?.length) return;
    const firstUser = event.messages.find((m) => m.role === 'user');
    if (firstUser && (!firstUser.content || !firstUser.content.length)) return;
    if (firstUser && hasDoingContext(firstUser.content)) return;

    if (firstUser) {
      firstUser.content.unshift({ type: 'text', text: DOING_CONTEXT });
    } else {
      event.messages.push({ role: 'user', content: [{ type: 'text', text: DOING_CONTEXT }] });
    }
  } catch (err) {
    console.error('[better-code] session hook failed:', err);
  }
}

/**
 * Initialize the Better Code plugin in OpenCode V2.
 * Time and space: O(n), where n is the total byte size of all SKILL.md files.
 */
async function setup(ctx) {
  // [knowledge] OpenCode V1 may invoke default.setup with a V1-shaped ctx;
  // ignore it so V1 is handled solely by BetterCodePlugin / default.server.
  if (
    !ctx ||
    !ctx.skill ||
    typeof ctx.skill.transform !== 'function' ||
    !ctx.session ||
    typeof ctx.session.hook !== 'function'
  ) {
    return;
  }

  try {
    const skills = loadSkills(SKILLS_DIR);
    await ctx.skill.transform((draft) => {
      for (const skill of skills) {
        try {
          draft.add(skill);
        } catch (err) {
          console.error(`[better-code] skill "${skill.id}" rejected by host, skipping:`, err);
        }
      }
    });
  } catch (err) {
    console.error('[better-code] skill registration failed:', err);
  }

  // [knowledge] Register on all three V2 request shapes so compaction and
  // generate requests share the same prompt-cache prefix as context turns.
  for (const hookName of ['context', 'compaction', 'generate']) {
    try {
      await ctx.session.hook(hookName, injectDoingContext);
    } catch (err) {
      console.error(`[better-code] session hook registration failed (${hookName}):`, err);
    }
  }
}

export default {
  id: 'better-code',
  server: BetterCodePlugin,
  setup,
};
