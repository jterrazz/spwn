import { bindWatch, isPlanning } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { carry } from '../../kernel/command/carried.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { readingWithin } from '../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../kernel/confirmation/racing.ts';
import { admittedFor } from '../device/contract/presented.ts';
import { watch } from './contract/facts.ts';
import { Facts, touches } from './internal/application/facts.ts';
import type { Kept, Time } from './internal/application/facts.ts';
import { keyOf, telling } from './internal/application/telling.ts';

export type { Kept } from './internal/application/facts.ts';

// value: by the name of a read, what tells it that what it reads changed.
export type Folders = ReadonlyMap<string, NonNullable<Kept['folder']>>;

function after(ms: number, done: () => void): () => void {
    const timer = setTimeout(done, ms);
    return () => {
        clearTimeout(timer);
    };
}

// invariant: a device that is not this Mac is never handed a kept answer, nor is a preview, nor a reading that gives its
// guests less time than a call does: each asks the read itself.
function passes(context: Context): boolean {
    return (
        admittedFor(context) !== undefined ||
        isPlanning(context) ||
        readingWithin(context) !== undefined
    );
}

// invariant: an act that is running must see what it just did, so a read it may change is asked beside the table.
function keeping(facts: Facts, acts: readonly string[], kept: Kept): Handler {
    const { fresh, handler } = kept;
    return {
        invoke: async (context, raw, each) => {
            if (passes(context)) {
                return await handler.invoke(context, raw, each);
            }
            if (acts.some((act) => touches(fresh, act))) {
                facts.passed(keyOf(kept, raw));
                return await handler.invoke(context, raw, each);
            }
            const fact = facts.fact(keyOf(kept, raw), raw, kept);
            const answer = await unlessEnded(context.signal, facts.ask(fact));
            if (answer === undefined) {
                throw new Error(`${handler.meta().name}: nobody waits for its answer`);
            }
            return answer;
        },
        meta: () => handler.meta(),
    };
}

// value: the calls of the program over one table: each read that declares how long it is worth showing answers from it,
// and `facts.watch` tells what changes. `acting` is what the one place that wraps every act calls when it begins, and
// what it answers when it ends; `end` ends each read under way with the engine. A call that names a secret is never
// kept, whatever it declares.
export function compose(given: {
    readonly after?: Time['after'];
    readonly calls: readonly Handler[];
    readonly folders?: Folders | undefined;
    readonly late: Time['late'];
    readonly now: () => number;
    readonly random?: ((count: number) => Uint8Array) | undefined;
}): {
    readonly acting: (act: string) => () => void;
    readonly calls: readonly Handler[];
    readonly end: () => Promise<void>;
} {
    const time = { after: given.after ?? after, late: given.late, now: given.now };
    const facts = new Facts(time);
    const acts: string[] = [];
    const drawn = given.random?.(16) ?? crypto.getRandomValues(new Uint8Array(16));
    const epoch = Buffer.from(drawn).toString('hex');
    const kept = new Map<string, Kept>();
    for (const handler of given.calls) {
        const { fresh, name, secret } = handler.meta();
        if (fresh !== undefined && secret !== true) {
            kept.set(name, { folder: given.folders?.get(name), fresh, handler });
        }
    }
    const calls = given.calls.map((handler) => {
        const one = kept.get(handler.meta().name);
        return one === undefined ? handler : keeping(facts, acts, one);
    });
    const watching = bindWatch(watch, async (context, input, each) => {
        const { epoch: held, want } = input;
        const asked = { epoch: held, want: want ?? [] };
        await telling({ carry, epoch, facts, kept, time }, context, asked, each);
    });
    const stale = (act: string): void => {
        facts.stale(({ fresh }) => touches(fresh, act));
    };
    return {
        // invariant: what an act may change is stale when it begins and again when it ends, however it ends.
        acting: (act) => {
            acts.push(act);
            stale(act);
            return () => {
                acts.splice(acts.indexOf(act), 1);
                stale(act);
            };
        },
        calls: [...calls, watching],
        end: async () => {
            await facts.end();
        },
    };
}
