import type { Thread } from './contract.ts';

const entities: Record<string, string> = { '"': '&quot;', '&': '&amp;', '<': '&lt;', '>': '&gt;' };

function escaped(text: string): string {
    return text.replaceAll(/["&<>]/gu, (character) => entities[character] ?? character);
}

/** A channel of the board drawn from the document `board.read` answers, and from nothing else. */
export function thread(document: Thread): string {
    const messages = document.messages
        .map((message) => `<li value="${String(message.number)}">${escaped(message.text)}</li>`)
        .join('');
    return `<section class="thread"><h1>#${escaped(document.channel)}</h1><ol>${messages}</ol></section>`;
}
