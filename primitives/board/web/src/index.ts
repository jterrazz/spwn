import { isThread, thread } from '../../display/thread.ts';
import type { Ask } from './ask.ts';

export { type Ask, program } from './ask.ts';

/** The page of one channel: the document asked for, then drawn by the display of the brick. */
export function page(ask: Ask, channel: string): string {
    const document = ask(['board', 'read', channel]);
    if (!isThread(document)) {
        throw new TypeError(`board read ${channel} did not answer a thread`);
    }
    return `<!doctype html><title>#${channel}</title>${thread(document)}`;
}
