import type { Context } from '../../../../kernel/confirmation/context.ts';
import { asksPerson } from '../../../../kernel/confirmation/shown.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { unproved } from '../../contract/modes.ts';
import type { Images } from './images.ts';

// invariant: a delete that would be refused is refused before its name is asked, whoever asks, so no command it would
// refuse is offered. A doubt alone waits for a person, who lifts it at a terminal or in the window.
export async function seenBy(
    context: Context,
    known: Images,
    input: { readonly image: string },
): Promise<string> {
    const person = asksPerson(context);
    try {
        const seen = await known.judged(context, input);
        return person ? seen : '';
    } catch (error) {
        if (person || held(error)?.mode.code !== unproved.code) {
            throw error;
        }
        return '';
    }
}
