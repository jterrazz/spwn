import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { accepted } from '../../../composition.ts';
import type { Answer } from '../../../composition.ts';

// value: the owner at this Mac, who gives the answer a proof says, and whose every question is counted.
export class Presence {
    answer: Answer = accepted;
    readonly asked: string[] = [];
    // value: what the owner's answer waits on once he is asked; he answers at once unless a proof holds it.
    holding: (() => Promise<void>) | undefined;

    async ask(_context: Context, reason: string): Promise<Answer> {
        this.asked.push(reason);
        await this.holding?.();
        return this.answer;
    }
}
