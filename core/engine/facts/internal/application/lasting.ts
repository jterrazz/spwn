import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../../../kernel/confirmation/racing.ts';
import type { Last, Own } from '../../contract/lasting.ts';
import type { Kept } from './fact.ts';
import type { Facts } from './facts.ts';

// invariant: a word is said with the date its read began, never the one it was asked at, and none is said past its age
// (`Facts.last`): why it could not be read is, and since when. A device that is not this Mac is handed no kept word.
export function lasting(
    facts: Facts,
    now: () => number,
    passes: (context: Context) => boolean,
): Last {
    return <T extends object>({ fresh, name, read, settledBy }: Own<T>) => {
        // value: each answer of this read under itself: the table holds those of any read, and this gives back its type.
        const answers = new WeakMap<object, T>();
        const partly = async (context: Context, key: string, acts?: readonly string[]) => {
            const said = await read(context, key, acts);
            answers.set(said, said);
            return said;
        };
        const handler: Kept['handler'] = {
            invoke: async (context, key) => await partly(context, key),
            meta: () => ({ name }),
        };
        const kept: Kept = { fresh, handler, own: true, partly, settledBy };
        return async (context, of) => {
            if (passes(context)) {
                const at = now();
                return { at, said: await read(context, of) };
            }
            const fact = facts.fact(`${name} ${of}`, of, kept);
            const word = await unlessEnded(context.signal, facts.last(fact));
            context.signal.throwIfAborted();
            if (word !== undefined && 'failure' in word) {
                return { failure: word.failure, since: fact.good?.at };
            }
            const answer = word?.answer;
            const said =
                typeof answer === 'object' && answer !== null ? answers.get(answer) : undefined;
            if (word === undefined || said === undefined) {
                throw new Error(`${name} has no word of ${of}`);
            }
            return { at: word.at, said };
        };
    };
}
