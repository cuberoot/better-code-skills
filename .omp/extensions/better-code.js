/**
 * Better Code extension for Oh My Pi (omp) and Pi.
 *
 * Injects the Doing task-tracking reminder on provider context requests
 * without mutating session history. Skills are discovered automatically
 * from the package's skills/ directory.
 */

import { DOING_CONTEXT } from '../../.opencode/plugins/better-code.js';

/**
 * Return true if message already contains the injected DOING_CONTEXT reminder.
 * Time: O(k), where k is the number of parts in message.content.
 */
function messageHasDoingContext(message) {
  const content = message?.content;
  if (typeof content === 'string') return content === DOING_CONTEXT;
  if (!Array.isArray(content)) return false;
  return content.some((part) => part?.type === 'text' && part.text === DOING_CONTEXT);
}

/**
 * Return the index of the first message that is not a leading compactionSummary.
 * Time: O(m), where m is the number of leading compaction summaries.
 */
function firstNonCompactionSummaryIndex(messages) {
  let index = 0;
  while (index < messages.length && messages[index]?.role === 'compactionSummary') {
    index += 1;
  }
  return index;
}

/**
 * Register the Better Code context handler with an Oh My Pi / Pi extension host.
 */
export default function betterCodeExtension(pi) {
  pi.on('context', async (event) => {
    if (!Array.isArray(event?.messages)) return undefined;
    if (event.messages.some(messageHasDoingContext)) return undefined;

    const reminder = {
      role: 'user',
      content: [{ type: 'text', text: DOING_CONTEXT }],
      timestamp: Date.now(),
    };
    const insertAt = firstNonCompactionSummaryIndex(event.messages);
    return {
      messages: [
        ...event.messages.slice(0, insertAt),
        reminder,
        ...event.messages.slice(insertAt),
      ],
    };
  });
}
