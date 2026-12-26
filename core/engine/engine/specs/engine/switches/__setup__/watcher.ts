import { machineSpace } from '../../../../../../extension/extension.ts';
import type { Extension } from '../../../../../../extension/extension.ts';

// value: what the watcher did, in its order: `check <machine>` for a check read, `job <machine>` for a job run, and
// `leaves <machine>` for what it let go.
export const watched: string[] = [];

let holding = false;

// value: from now on, whether what the watcher holds refuses to be let go.
export function holds(refused: boolean): void {
    holding = refused;
}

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
                every: 60,
                name: 'watch',
                run: async (_context, machine) => {
                    watched.push(`job ${machine.name()}`);
                    await Promise.resolve();
                },
                why: 'a job of the proofs',
            },
        ],
        leaves: async (_context, machine) => {
            watched.push(`leaves ${machine.name()}`);
            await (holding
                ? Promise.reject(new Error('the hold did not answer'))
                : Promise.resolve());
        },
        name: 'watcher',
        space: machineSpace,
        summary: 'A part of the proofs that holds something alive on a machine.',
    };
}
