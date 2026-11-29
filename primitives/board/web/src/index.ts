import type { Thread } from '../../display/contract.ts';
import { thread } from '../../display/thread.ts';
import type { Ask } from './ask.ts';

export { type Ask, program } from './ask.ts';

/** The page of one channel: the document asked for, then drawn by the display of the brick. */
export async function page(ask: Ask, channel: string): Promise<string> {
    const document = (await ask(['board', 'read', channel])) as Thread;
    return `<!doctype html><title>#${channel}</title>${thread(document)}`;
}
