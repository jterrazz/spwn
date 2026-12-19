import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { document, field } from './differential.ts';
import type { Side } from './differential.ts';
import type { Settled } from './settled.ts';
import type { Held } from './socket.ts';
import { unclocked } from './stores.ts';

type Frozen = {
    readonly calls: readonly string[];
    readonly held: Readonly<Record<string, string>>;
    readonly left: readonly string[];
    readonly settled: Settled;
    readonly told: Readonly<Record<string, string>>;
};

function textsOf(of: unknown): Readonly<Record<string, string>> {
    return typeof of === 'object' && of !== null
        ? Object.fromEntries(
              Object.entries(of).filter(
                  (one): one is [string, string] => typeof one[1] === 'string',
              ),
          )
        : {};
}

// value: what a world kept when nothing ran in it and no state was left.
const nothing: Settled = { ran: [], state: '' };

function texts(of: unknown): readonly string[] {
    return Array.isArray(of) ? of.filter((one) => typeof one === 'string') : [];
}

function thawed(fixture: string): Frozen {
    const read = document(readFileSync(fixture, 'utf8'));
    const state = field(field(read, 'settled'), 'state');
    return {
        calls: texts(field(read, 'calls')),
        held: textsOf(field(read, 'held')),
        left: texts(field(read, 'left')),
        settled: {
            ran: texts(field(field(read, 'settled'), 'ran')),
            state: typeof state === 'string' ? state : '',
        },
        told: textsOf(field(read, 'told')),
    };
}

// value: what the oracle told on each watch's accepted line within the bound when its answers were frozen, each held
// open; a line it was never asked reads closed, so a watch added after the Go is gone cannot pass for one it held.
export function frozenHeld(fixture: string): ReadonlyMap<string, Held> {
    const kept = existsSync(fixture) ? thawed(fixture).held : {};
    return new Map(Object.entries(kept).map(([line, read]) => [line, { closed: false, read }]));
}

// value: the calls the oracle composed when its answers were frozen, as the fixture keeps them.
export function frozenCalls(fixture: string): readonly string[] {
    return existsSync(fixture) ? thawed(fixture).calls : [];
}

// value: what the oracle's world kept when its answers were frozen; nothing ran and no state for a fixture that has none.
export function frozenSettled(fixture: string): Settled {
    return existsSync(fixture) ? thawed(fixture).settled : nothing;
}

// value: a side recorded, which `keep` writes to its fixture, with what its world kept, once the run that asked it is
// judged green.
export type Recorded = Side & {
    readonly keep: (world?: Settled, held?: ReadonlyMap<string, Held>) => void;
};

// invariant: a side recorded answers as the side it wraps and writes nothing as it ends; `keep`, called once the
// comparison is green and never before, writes the calls the oracle composes, each line asked with its answer, the
// files left and what its world kept, to the fixture: the oracle's answers frozen, for the day its Go is gone.
export function recorded(side: Side, fixture: string, calls: readonly string[] = []): Recorded {
    const told: Record<string, string> = {};
    let left: readonly string[] = [];
    return {
        ask: async (line) => {
            const answer = unclocked(line, await side.ask(line));
            told[line] = answer;
            return answer;
        },
        end: async () => {
            await side.end();
            left = side.left();
        },
        keep: (world, held = new Map()) => {
            const kept: Frozen = {
                calls,
                held: Object.fromEntries([...held].map(([line, one]) => [line, one.read])),
                left,
                settled: world ?? nothing,
                told,
            };
            mkdirSync(dirname(fixture), { recursive: true });
            writeFileSync(fixture, `${JSON.stringify(kept, undefined, 4)}\n`);
        },
        left: () => side.left(),
    };
}

// invariant: a frozen oracle answers each line as the fixture recorded it, and a line it was never asked as no
// answer at all, so a line added after the Go is gone cannot pass for one the oracle answered.
export function frozen(fixture: string): Side {
    const kept = existsSync(fixture)
        ? thawed(fixture)
        : { calls: [], held: {}, left: [], settled: nothing, told: {} };
    return {
        ask: async (line) =>
            await Promise.resolve(kept.told[line] ?? `the frozen oracle was never asked ${line}\n`),
        end: async () => {
            await Promise.resolve();
        },
        left: () => kept.left,
    };
}
