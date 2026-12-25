import type { Context } from '../../../../kernel/confirmation/context.ts';
import { asksPerson } from '../../../../kernel/confirmation/shown.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { occupied, running } from '../../contract/modes.ts';
import type { Images } from './images.ts';

const refusing: ReadonlySet<string> = new Set([occupied.code, running.code]);

// invariant: a delete that the guest there refuses is refused before its name is asked, whoever asks, so no command it
// would refuse is offered. Whoever is no person is told nothing else before the name: a doubt waits for a person, who
// lifts it at a terminal or in the window, and a name that is no image is answered once it is typed again.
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
        if (person || refusing.has(held(error)?.mode.code ?? '')) {
            throw error;
        }
        return '';
    }
}
