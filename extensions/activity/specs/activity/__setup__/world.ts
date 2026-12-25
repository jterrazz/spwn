import { background, reads } from '@spwn/core/engine/extensiontest';
import type { Machine, System } from '@spwn/core/engine/extensiontest';
import type { Extension, Job, Page } from '@spwn/core/extension';
import { packageData } from '@spwn/test/data';
import { composeMachine, macos, states, ubuntu } from '@spwn/test/double';
import type { Machine as Emulated } from '@spwn/test/double';

import { at } from './clock.ts';
import { shelled } from './shell.ts';

// value: a machine of the test package's attested doubles, which a proof hands the work of the extension to.
export type { Emulated };

// invariant: a proof composes its own Ubuntu and Mac, fresh, of the package's attested doubles, and hands every act of
// the extension that runs on them to the machine by `hosted(...)`, so their time moves only under what they hand; the
// proof's `afterEach(settled)` settles them.
export function fresh(): { readonly linux: Emulated; readonly mac: Emulated } {
    const data = packageData();
    return {
        linux: composeMachine(ubuntu, { data }),
        mac: composeMachine(macos, { data }),
    };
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

// invariant: a system of the harness over a machine the proof composed answers every run by that machine, so what the
// extension runs is what that machine answers, on its time; it boots with no ground, since the extension declares no
// home, and refuses one.
export function over(machine: Emulated, name: string): System {
    return shelled({
        boot: (ground) => {
            if (ground !== undefined) {
                throw new Error(`${name}: the machine of a proof boots with its own home alone`);
            }
            return { run: (argv) => machine.run({ argv }) };
        },
        name,
    });
}

// value: the Ubuntu of a proof, its kernel now reporting that load on its two processors, and that much written and
// received since it started.
function loaded(system: Emulated, load: number, written: number, received: number): void {
    const held = system.read(states.hardware);
    const taken = system.snapshot();
    system.restore({
        ...taken,
        states: {
            ...taken.states,
            hardware: {
                ...held,
                hardware: { ...held.hardware, load: [load, 0, 0], received, written },
            },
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
    const when = at(second).toISOString().replace('.000Z', 'Z');
    return `{"at":"${when}","system":"linux","cores":2,"busy":${String(busy)},${memory},${disk},"written":${String(wrote[second])},"received":${String(came[second])}}`;
}

// value: what the Ubuntu of the proofs reports of its memory and its disk.
export const ubuntuNow =
    '"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224}';

// value: the one sample of a Mac as its ground holds it, taken at noon.
export const macSample =
    '{"at":"2026-11-29T12:00:00Z","system":"macos","cores":8,"busy":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"written":8589934592,"received":1073741824}';

// value: one beat of the proofs: the moment it is told, that many seconds after noon, and the Ubuntu of the proof that
// reports that load then.
export interface Beat {
    readonly load: number;
    readonly second: number;
    readonly system: Emulated;
}

// value: the job of the extension told the moment of the beat, on the Ubuntu of the proof reporting its load, with what
// it wrote and received by then.
export async function beat(e: Extension, machine: Machine, told: Beat): Promise<void> {
    const { load, second, system } = told;
    loaded(system, load, wrote[second] ?? 0, came[second] ?? 0);
    await job(e).run(background(), machine.on(over(system, 'ubuntu-24.04')), at(second));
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
