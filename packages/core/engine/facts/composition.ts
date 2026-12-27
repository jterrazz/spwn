import { bindWatch, isPlanning } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import { carry } from '../../kernel/command/carried.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { readingWithin } from '../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../kernel/confirmation/racing.ts';
import { admittedFor } from '../device/contract/presented.ts';
import { watch } from './contract/facts.ts';
import type { Last } from './contract/lasting.ts';
import { standsOn, touches } from './internal/application/fact.ts';
import type { Call, Changed, Folder, Time, Whose } from './internal/application/fact.ts';
import { Facts } from './internal/application/facts.ts';
import { lasting } from './internal/application/lasting.ts';
import { Look } from './internal/application/look.ts';
import type { Looking } from './internal/application/look.ts';
import { keyOf, telling } from './internal/application/telling.ts';

export { standsOn, touches } from './internal/application/fact.ts';
export type { Changed } from './internal/application/fact.ts';

// value: by the name of a read, what tells it that what it reads changed.
export type Folders = ReadonlyMap<string, Folder>;

// value: how long an act waits for whoever looks to be handed what it changed, in milliseconds.
const seen = 2000;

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
function keeping(facts: Facts, acts: readonly string[], kept: Call): Handler {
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

// invariant: a read that keeps what it found, such as `checks.run`, may change an answer that names it: when it ends, it
// says so as an act does.
function saying(handler: Handler, stale: (read: string) => void): Handler {
    return {
        invoke: async (context, raw, each) => {
            try {
                return await handler.invoke(context, raw, each);
            } finally {
                stale(handler.meta().name);
            }
        },
        meta: () => handler.meta(),
    };
}

// value: the reads that declare how long they are worth showing, by their names: never one that names a secret.
function keptOf(
    calls: readonly Handler[],
    folders: Folders | undefined,
    whose: ((read: Meta) => Whose) | undefined,
): ReadonlyMap<string, Call> {
    const kept = new Map<string, Call>();
    for (const handler of calls) {
        const meta = handler.meta();
        const { fresh, name, secret } = meta;
        if (fresh !== undefined && secret !== true) {
            kept.set(name, { folder: folders?.get(name), fresh, handler, whose: whose?.(meta) });
        }
    }
    return kept;
}

// value: each call of the program as the table answers it: a read it keeps, one another read stands on, or as it is.
function answering(
    calls: readonly Handler[],
    kept: ReadonlyMap<string, Call>,
    table: {
        readonly acts: readonly string[];
        readonly facts: Facts;
        readonly stale: (call: string) => void;
    },
): readonly Handler[] {
    const named = new Set([...kept.values()].flatMap(({ fresh }) => fresh.after));
    return calls.map((handler) => {
        const { acts: does, confirms, name, plans } = handler.meta();
        const one = kept.get(name);
        if (one !== undefined) {
            return keeping(table.facts, table.acts, one);
        }
        return named.has(name) && !does && !confirms && !plans
            ? saying(handler, table.stale)
            : handler;
    });
}

// invariant: whoever looks at the machines is waited for, a bounded while, until it was handed what an act did to them.
// Only what a folder holds is waited for, which is read at once; no other read holds an act back.
function seenBy(facts: Facts, wait: Time['after']): (act: string) => Promise<void> {
    return async (act) => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const drop = wait(seen, () => {
            resolve(undefined);
        });
        const held = facts.shown(
            ({ folder, fresh }) => folder !== undefined && touches(fresh, act),
        );
        await Promise.race([held, promise]);
        drop();
    };
}

// invariant: what an act settled on one machine is read again before the act answers, for a bounded while: whoever reads
// after it is told what is, not what it ended. `made` is what the key of each read of that machine ends with.
function settling(facts: Facts, wait: Time['after']): (act: string, made: string) => Promise<void> {
    return async (act, made) => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const drop = wait(seen, () => {
            resolve(undefined);
        });
        const read = facts.settle(
            ({ raw, settledBy = [] }) => settledBy.includes(act) && raw.endsWith(made),
            act,
        );
        await Promise.race([read, promise]);
        drop();
    };
}

// value: the reads begun behind an answer, which nobody who asked waits for, and the engine's end does.
class Behind {
    #work: Promise<unknown> = Promise.resolve();

    add(work: Promise<void>): void {
        this.#work = Promise.allSettled([this.#work, work]);
    }

    async end(facts: Facts): Promise<void> {
        await facts.end();
        await this.#work;
    }
}

// invariant: what an act may change is stale when it begins and again when it ends, however it ends.
function actingOn(facts: Facts, acts: string[], stale: (call: string) => void) {
    return (act: string): ((settled?: boolean) => void) => {
        acts.push(act);
        stale(act);
        return (settled) => {
            acts.splice(acts.indexOf(act), 1);
            facts.stale(
                ({ fresh, settledBy = [] }) =>
                    !(settled === true && settledBy.includes(act)) && touches(fresh, act),
            );
        };
    };
}

// value: the calls of the program over one table: each read that declares how long it is worth showing answers from it,
// and `facts.watch` tells what changes. `acting` is what the one place that wraps every act calls when it begins, and
// what it answers when it ends; `end` ends each read under way with the engine. A call that names a secret is never
// kept, whatever it declares. `last` keeps a read of the engine's own, `changed` is told each fact whose words changed,
// `aged` says the answers of one read are to be read again, and `again`, called at each beat, asks once more what a slow
// guest cut. `looking` has the reads that begin together share one look at the machines, and `whose` tells the machine
// a read names from another made since under its name. `seen` ends
// once whoever looks at the machines was handed what that act did to them, or waited long enough, and `settle` once what
// that act settled on one machine was read again; what it settled is then not stale by its end.
export function compose(given: {
    readonly after?: Time['after'];
    readonly calls: readonly Handler[];
    readonly changed?: (changed: Changed) => void;
    readonly folders?: Folders | undefined;
    readonly late: Time['late'];
    readonly looking?: Looking | undefined;
    readonly now: () => number;
    readonly random?: ((count: number) => Uint8Array) | undefined;
    readonly whose?: (read: Meta) => Whose;
}): {
    readonly acting: (act: string) => (settled?: boolean) => void;
    readonly aged: (read: string) => void;
    readonly again: () => Promise<void>;
    readonly calls: readonly Handler[];
    readonly end: () => Promise<void>;
    readonly last: Last;
    readonly seen: (act: string) => Promise<void>;
    readonly settle: (act: string, made: string) => Promise<void>;
} {
    const { late, now } = given;
    const look = new Look(given.looking ?? ((context) => context), now);
    const time = { after: given.after ?? after, late, look, now };
    // invariant: a read of the engine's own and a call never say two things of one state: what changed has the other
    // read again where one names the other. Two calls never do so, so no two of them turn for ever.
    // What a call found of one machine settles what a read of the engine's own says of that machine, as an act does.
    const behind = new Behind();
    const facts: Facts = new Facts(time, (changed, holder) => {
        const { name } = changed;
        facts.stale(({ fresh, own }) => (own === true) !== changed.own && standsOn(fresh, name));
        if (!changed.own && holder !== undefined) {
            behind.add(settle(name, holder));
        }
        given.changed?.(changed);
    });
    const settle = settling(facts, time.after);
    const acts: string[] = [];
    const drawn = given.random?.(16) ?? crypto.getRandomValues(new Uint8Array(16));
    const epoch = Buffer.from(drawn).toString('hex');
    const kept = keptOf(given.calls, given.folders, given.whose);
    const stale = (call: string): void => {
        facts.stale(({ fresh }) => touches(fresh, call));
    };
    const watching = bindWatch(watch, async (context, input, each) => {
        const asked = { epoch: input.epoch, want: input.want ?? [] };
        await telling({ carry, epoch, facts, kept, time }, context, asked, each);
    });
    return {
        acting: actingOn(facts, acts, stale),
        aged: (read) => {
            facts.stale(({ handler }) => handler.meta().name === read);
        },
        again: facts.again.bind(facts),
        calls: [...answering(given.calls, kept, { acts, facts, stale }), watching],
        end: behind.end.bind(behind, facts),
        last: lasting(facts, now, (context) => admittedFor(context) !== undefined),
        seen: seenBy(facts, time.after),
        settle,
    };
}
