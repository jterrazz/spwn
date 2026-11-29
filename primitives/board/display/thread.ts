import type { Thread } from './contract.ts';

const entities: Record<string, string> = { '"': '&quot;', '&': '&amp;', '<': '&lt;', '>': '&gt;' };

function escaped(text: string): string {
    return text.replaceAll(/["&<>]/gu, (character) => entities[character] ?? character);
}

/** Whether a document a host was answered is the thread this display draws. */
export function isThread(document: unknown): document is Thread {
    if (typeof document !== 'object' || document === null) {
        return false;
    }
    return (
        typeof Reflect.get(document, 'channel') === 'string' &&
        Array.isArray(Reflect.get(document, 'messages'))
    );
}

/** A channel of the board drawn from the document `board.read` answers, and from nothing else. */
export function thread(document: Thread): string {
    const messages = document.messages
        .map((message) => `<li value="${String(message.number)}">${escaped(message.text)}</li>`)
        .join('');
    return `<section class="thread"><h1>#${escaped(document.channel)}</h1><ol>${messages}</ol></section>`;
}
