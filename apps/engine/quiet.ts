import type { Caller } from '@spwn/core/kernel/call/caller';

import { write } from './serve.ts';
import type { Log, Logged } from './serve.ts';

// value: how many lines of the log one machine may cause in an hour, and the most characters of each.
export const quiet = { characters: 256, every: 3_600_000, lines: 30 };

type Spoken = { from: number; left: number; lines: number };

const spoken = new WeakMap<Log, Map<string, Spoken>>();

// value: what one machine wrote this hour, begun anew once the hour passed; the machines silent since are forgotten.
function hour(log: Log, now: number, creation: string): Spoken {
    const all = spoken.get(log) ?? new Map<string, Spoken>();
    spoken.set(log, all);
    for (const [one, { from, left }] of all) {
        if (left === 0 && Math.abs(now - from) >= quiet.every) {
            all.delete(one);
        }
    }
    const found = all.get(creation) ?? { from: now, left: 0, lines: 0 };
    all.set(creation, found);
    return found;
}

// invariant: the log is the owner's, and its oldest lines go as it grows, so what a machine asks fills only a few short
// lines an hour. Those past them are counted, and the count is the first line of its next hour. A call nobody but the
// owner asked is written as it is.
export function writeFor(
    caller: Caller | undefined,
    logged: Logged,
    line: Parameters<typeof write>[2],
): void {
    const { log } = logged;
    const now = logged.now();
    if (caller === undefined) {
        write(log, now, line);
        return;
    }
    const one = hour(log, now, caller.creation);
    if (Math.abs(now - one.from) >= quiet.every) {
        const { left } = one;
        Object.assign(one, { from: now, left: 0, lines: 1 });
        write(log, now, {
            about: 'engine',
            says: `${String(left)} more lines about what ${caller.id} asked were left out`,
        });
    }
    if (one.lines >= quiet.lines) {
        one.left += 1;
        return;
    }
    one.lines += 1;
    const { about, says } = line;
    const short = says.length > quiet.characters ? `${says.slice(0, quiet.characters - 1)}…` : says;
    write(log, now, { about, says: short });
}
