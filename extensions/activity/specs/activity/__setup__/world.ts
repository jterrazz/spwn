import type { Extension, Job, Page } from '@spwn/core/extension';
import { background, reads, systemOf } from '@spwn/core/extensiontest';
import type { Machine } from '@spwn/core/extensiontest';
import { defineSystem, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import { hardware } from './meter.ts';

const noon = Date.UTC(2026, 10, 29, 12, 0, 0);

// value: a moment of the proofs, that many seconds after noon on the day the clock is held at.
export function at(second: number): Date {
    return new Date(noon + second * 1000);
}

// value: what a sample of that moment says of when it was taken.
export function stamp(second: number): string {
    return at(second).toISOString().replace('.000Z', 'Z');
}

export function job(e: Extension): Job {
    const [first] = e.jobs ?? [];
    if (first === undefined) {
        throw new Error('the extension declares no job');
    }
    return first;
}

export function shown(e: Extension): Page {
    const [first] = e.pages ?? [];
    if (first === undefined) {
        throw new Error('the extension declares no page');
    }
    return first;
}

// value: Ubuntu, its kernel reporting that load on its two processors, and that much written and received since it
// started.
function loaded(load: number, written: number, received: number): SystemDefinition {
    return defineSystem({
        ...ubuntu,
        ground: {
            ...ubuntu.ground,
            hardware: { ...hardware(ubuntu), load: [load, 0, 0], received, written },
        },
    });
}

// value: what the disks of the Ubuntu of the proofs wrote and its network received by each beat: 12 MB/s and 2.1 MB/s
// over the first minute, 2 MB/s and 0.5 MB/s over the nine after it.
export const wrote: Readonly<Record<number, number>> = {
    0: 2_147_483_648,
    30: 2_147_483_648,
    60: 2_867_483_648,
    600: 3_947_483_648,
};

export const came: Readonly<Record<number, number>> = {
    0: 734_003_200,
    30: 734_003_200,
    60: 860_003_200,
    600: 1_130_003_200,
};

// value: a sample of Ubuntu as its ground holds it, taken at that second after noon, that busy.
export function linux(second: number, busy: number): string {
    const memory = '"memory":{"used":897101824,"total":4118327296}';
    const disk = '"disk":{"used":4978831360,"total":31025332224}';
    return `{"at":"${stamp(second)}","system":"linux","busy":${String(busy)},${memory},${disk},"written":${String(wrote[second])},"received":${String(came[second])}}`;
}

// value: what the Ubuntu of the proofs reports of its memory and its disk.
export const ubuntuNow =
    '"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224}';

// value: the one sample of a Mac as its ground holds it, taken at noon.
export const macSample =
    '{"at":"2026-11-29T12:00:00Z","system":"macos","busy":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"written":8589934592,"received":1073741824}';

// value: the job of the extension told that moment, on Ubuntu reporting that load, with what it wrote and received by then.
export async function beat(
    e: Extension,
    machine: Machine,
    second: number,
    load: number,
): Promise<void> {
    const system = loaded(load, wrote[second] ?? 0, came[second] ?? 0);
    await job(e).run(background(), machine.on(systemOf(system)), at(second));
}

export async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the document of the page of a machine, drawn from what `activity.show` answered over the span, as any caller
// reads it, with the programs the reading ran.
export async function drawing(
    e: Extension,
    machine: Machine,
    span: string,
): Promise<{ readonly document: string; readonly ran: readonly string[] }> {
    const before = machine.ran.length;
    const read = reads(e, shown(e), async () => await Promise.resolve(machine));
    const document = await read?.(background(), machine.name(), span);
    return { document: JSON.stringify(document), ran: machine.ran.slice(before) };
}
