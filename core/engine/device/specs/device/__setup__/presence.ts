import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { accepted } from '../../../composition.ts';
import type { Answer } from '../../../composition.ts';

// value: the sheet that asks the owner at this Mac, answering what it is told to, and keeping each reason it showed.
export class Presence {
    answer: Answer = accepted;
    readonly reasons: string[] = [];

    async ask(_context: Context, reason: string): Promise<Answer> {
        this.reasons.push(reason);
        return await Promise.resolve(this.answer);
    }
}
