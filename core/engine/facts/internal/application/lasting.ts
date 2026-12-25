import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../../../kernel/confirmation/racing.ts';
import type { Last, Own } from '../../contract/lasting.ts';
import type { Facts, Kept } from './facts.ts';

// value: how many words of one read are held: the one written longest ago is let go first.
const most = 128;

// invariant: the word is the last answer that was one, handed at once: an answer stale, failed or being read never takes
// it away. A key with no word yet waits for its first read, and fails as that did. A device that is not this Mac is
// handed no kept word.
export function lasting(facts: Facts, passes: (context: Context) => boolean): Last {
    return <T>({ fresh, name, read }: Own<T>) => {
        const words = new Map<string, T>();
        const handler: Kept['handler'] = {
            invoke: async (context, key) => {
                const word = await read(context, key);
                words.delete(key);
                words.set(key, word);
                for (const oldest of [...words.keys()].slice(0, -most)) {
                    words.delete(oldest);
                }
                return word;
            },
            meta: () => ({ name }),
        };
        const kept: Kept = { fresh, handler, own: true };
        return async (context, of) => {
            if (passes(context)) {
                return await read(context, of);
            }
            const fact = facts.fact(`${name} ${of}`, of, kept);
            await unlessEnded(context.signal, facts.last(fact));
            context.signal.throwIfAborted();
            const word = words.get(of);
            if (word !== undefined) {
                return word;
            }
            throw fact.found.failure ?? new Error(`${name} has no word of ${of}`);
        };
    };
}
