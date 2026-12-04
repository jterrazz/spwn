import { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { anew, composing } from '../../../../shipped.ts';
import { ofOneFolder, readsOfAFolder, readsOnAMac, recorded } from './footprint.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the looking calls of the pages a Mac draws of itself, typed as the command line types them, as the oracle's
// twin asked them: the status, what needs the owner, the permissions, then This Mac's Overview, Storage, Sign-ins,
// Activity, Automations, Awake, Ports and Servers, and the beat of its clock.
export const lookedAtAsAMac: readonly (readonly string[])[] = [
    ['status'],
    ['needs', 'list'],
    ['permissions', 'list'],
    ...['overview read', 'storage show', 'accounts list', 'activity show', 'awake show'].map(
        (words) => [...words.split(' '), '--on', 'This Mac'],
    ),
    ['automations', 'list', '--on', 'This Mac', '--all'],
    ...['ports list', 'servers list'].map((words) => [...words.split(' '), '--on', 'This Mac']),
    ['engine', 'beat', 'This Mac'],
];

// value: whether a run, as a recorder writes it down, is a read of the pinned list: one of its reads, or a read of
// one folder.
export function pinnedRead(line: string): boolean {
    return (
        readsOnAMac.some((read) => recorded(read) === line) ||
        readsOfAFolder.some((read) => ofOneFolder(line, read))
    );
}

// invariant: the recorder stands in for the one door every program of the engine is run through: it writes each run
// down as `recorded` says it, and runs nothing it was handed but a pinned read, through the real door and on a Mac
// alone; any other run, and every run off a Mac, ends 127 with nothing said, as a program no folder holds.
function recorder(real: Runner, runs: string[]): Runner {
    return {
        run: async (context, command) => {
            const line = recorded([command.program, ...(command.args ?? [])]);
            runs.push(line);
            if (process.platform !== 'darwin' || !pinnedRead(line)) {
                return { errors: '', exit: 127, output: '' };
            }
            return await real.run(context, command);
        },
    };
}

// invariant: the shipped composition of the engine built as a Mac, in a home of the proof's own, every program it runs
// handed to the recorder in place of the system's door, the world's and the grounds' alike; no keychain, device nor
// sheet of the real Mac is composed, since the world is made as off a Mac. Each looking call is told as the command
// line tells it; what is answered is every run the engine made, in order.
export async function lookedAtByARecorder(home: string): Promise<readonly string[]> {
    const project = join(home, 'project');
    mkdirSync(project, { mode: 0o700 });
    const shipping = { cwd: project, executable: '/usr/bin/true', home, kernel, mac: true };
    const made = anew({ ...shipping, mac: false });
    const runs: string[] = [];
    const programs = recorder(made.system.programs, runs);
    const core = await composing(
        shipping,
        { ...made, system: { ...made.system, programs } },
        { ...made.world, programs },
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const program = new Program({ calls: core.calls, name: 'spwn' });
    for (const words of lookedAtAsAMac) {
        await program.told(background(), words);
    }
    return runs;
}
