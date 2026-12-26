import { decoded } from '../../../../kernel/call/awaited.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { drained } from '../../../../kernel/confirmation/drained.ts';
import { unlessEnded } from '../../../../kernel/confirmation/racing.ts';
import { notFound } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { notKept } from '../../contract/facts.ts';
import type { Change, Told } from '../../contract/facts.ts';
import type { Call, Fact, Time } from './fact.ts';
import type { Facts } from './facts.ts';

// value: how long a watch rests between two messages, in milliseconds: ten a second at most.
const rest = 100;

// value: the table a watch reads, and how a failure is written on the wire (`carry`).
type Table = {
    readonly carry: (failure: FailureError) => unknown;
    readonly epoch: string;
    readonly facts: Facts;
    readonly kept: ReadonlyMap<string, Call>;
    readonly time: Time;
};

// value: a call and its input under one name, however the input was written.
export function keyOf(kept: Call, raw: string): string {
    const meta = kept.handler.meta();
    return `${meta.name} ${marshal(decoded(meta, raw))}`;
}

function wanted({ facts, kept }: Table, text: string): readonly [Fact, number] {
    try {
        const said: unknown = JSON.parse(text);
        if (typeof said !== 'object' || said === null) {
            throw new TypeError('it is no document');
        }
        const given: Readonly<Record<string, unknown>> = { call: '', input: {}, rev: 0, ...said };
        const { call, input, rev } = given;
        const found = kept.get(String(call));
        if (found === undefined) {
            throw new TypeError(`${String(call)} is not kept`);
        }
        const raw = JSON.stringify(input);
        return [facts.fact(keyOf(found, raw), raw, found), Number(rev)];
    } catch (error) {
        throw notKept.because(text, error);
    }
}

// value: a fact whose read found nothing of that name, as one of a machine deleted.
function isGone({ found }: Fact): boolean {
    return found.failure?.mode.type === notFound;
}

function told(carry: Table['carry'], { at, crossed, found, key, rev }: Fact): Told {
    const { answer, failure } = found;
    const said = failure === undefined ? { answer } : { failure: carry(failure) };
    return { at: Math.trunc(at), key, rev, stale: crossed, ...said };
}

function taken({ carry, epoch }: Table, lacks: Set<Fact>): Change {
    const facts = [...lacks];
    lacks.clear();
    return {
        epoch,
        facts: facts.filter((fact) => !isGone(fact)).map((fact) => told(carry, fact)),
        gone: facts.filter((fact) => isGone(fact)).map(({ key }) => key),
        whole: false,
    };
}

// value: a wait that ends when it is rung.
function bell(): { readonly ring: () => void; readonly rung: Promise<true> } {
    const { promise: rung, resolve } = Promise.withResolvers<true>();
    return {
        ring: () => {
            resolve(true);
        },
        rung,
    };
}

// invariant: a watch holds the facts its reader lacks, never a queue of what they were: a reader slow to take a message
// is told next what each fact is by then, once. It is added and handed what the table holds in one turn, so no change
// falls between the two.
export async function telling(
    table: Table,
    context: Context,
    input: { readonly epoch: string; readonly want: readonly string[] },
    each: (change: Change) => void,
): Promise<void> {
    const { epoch, facts, time } = table;
    // invariant: whose each fact is comes first, for no wait to fall between what the table holds and what is handed.
    const named = input.want
        .map((text) => wanted(table, text)[0])
        .filter(({ whose }) => whose !== undefined);
    if (named.length > 0) {
        await Promise.all(named.map(async (fact) => await facts.mine(fact)));
    }
    const wants = input.want.map((text) => wanted(table, text));
    // invariant: a revision the table never reached, or that is no number, says that what the reader holds is not of
    // this run, whatever the epoch it names.
    const whole =
        input.epoch !== epoch || !wants.every(([{ rev }, held]) => held >= 0 && held <= rev);
    const lacks = new Set(
        wants.filter(([{ rev }, held]) => rev > (whole ? 0 : held)).map(([fact]) => fact),
    );
    const { signal } = context;
    let woken = bell();
    let handed = bell();
    const reader = async (fact: Fact): Promise<unknown> => {
        lacks.add(fact);
        woken.ring();
        return await handed.rung;
    };
    for (const [fact] of wants) {
        facts.look(fact, reader);
    }
    try {
        each({ ...taken(table, lacks), keys: wants.map(([{ key }]) => key), whole });
        facts.plan();
        while (!signal.aborted) {
            const rested = bell();
            const drop = time.after(rest, rested.ring);
            await unlessEnded(signal, rested.rung);
            drop();
            if (signal.aborted) {
                break;
            }
            if (lacks.size === 0) {
                woken = bell();
                await unlessEnded(signal, woken.rung);
                if (signal.aborted) {
                    break;
                }
            }
            await unlessEnded(signal, drained(context));
            if (!signal.aborted) {
                each(taken(table, lacks));
                handed.ring();
                handed = bell();
            }
        }
    } finally {
        facts.leave(reader);
        handed.ring();
    }
}
