import { machineSpace } from '../../../../../../extension/extension.ts';
import type { Extension } from '../../../../../../extension/extension.ts';

// value: what the watcher did, in its order: `check <machine>` for a check read, `job <machine>` for a job run, and
// `leaves <machine>` for what it let go.
export const watched: string[] = [];

// value: a part that holds something alive on a machine: its check and its job each write down that they ran, and it
// lets go what it holds as its switch turns off there.
export function watcher(): Extension {
    return {
        checks: [
            {
                name: 'watching',
                read: async (_context, machine) => {
                    watched.push(`check ${machine.name()}`);
                    return await Promise.resolve([
                        { repair: 'look at it', says: `${machine.name()} is watched` },
                    ]);
                },
            },
        ],
        jobs: [
            {
                every: 2,
                name: 'watch',
                run: async (_context, machine) => {
                    watched.push(`job ${machine.name()}`);
                    await Promise.resolve();
                },
            },
        ],
        leaves: async (_context, machine) => {
            watched.push(`leaves ${machine.name()}`);
            await Promise.resolve();
        },
        name: 'watcher',
        space: machineSpace,
        summary: 'A part of the proofs that holds something alive on a machine.',
    };
}
