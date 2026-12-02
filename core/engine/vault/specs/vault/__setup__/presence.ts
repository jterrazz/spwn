import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { accepted } from '../../../composition.ts';
import type { Answer } from '../../../composition.ts';

// value: the owner at this Mac, who gives the answer a proof says, and whose every question is counted.
export class Presence {
    answer: Answer = accepted;
    readonly asked: string[] = [];

    async ask(_context: Context, reason: string): Promise<Answer> {
        this.asked.push(reason);
        return await Promise.resolve(this.answer);
    }
}
