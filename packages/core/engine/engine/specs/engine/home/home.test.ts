import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { homeless, noMachine } from '../../../../host/host.ts';
import { doorOf, opened, scratch } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';

// value: the folder a proof lays in the home, and a file below it named by its whole path.
const keptFolder = 'kept';
const keptFile = 'kept/a';

const readHome = {
    answers: wire.document('', {
        holds: wire.bool(),
        below: wire.text(),
        reads: wire.text(),
        other: wire.bool(),
    }),
    errors: [homeless],
    example: 'homing read dev',
    inputs: {},
    mark: 'reads',
    name: 'homing.read',
    summary: 'Read the home of a machine.',
} as const;

// value: what a part granted the files of the host reads of a machine's home: whether it holds a folder, and where a
// whole path below it stands from it.
function homing(root: string): Extension {
    return {
        calls: [
            defineCall({
                declaration: readHome,
                run: async (context, machine) => {
                    const home = await machine.home(context);
                    const holds = await home.holds(context, keptFolder);
                    const [below] = await home.within(context, join(root, keptFile));
                    const [reads] = await home.read(context, keptFile);
                    const [, other] = await home.read(context, `${keptFolder}/b`);
                    return { holds, below, reads: new TextDecoder().decode(reads), other };
                },
                command: { on: 'machine', refuses: [] },
            }),
        ],
        grants: ['host-files'],
        name: 'homing',
        space: machineSpace,
        summary: 'A part of the proofs that reads the home of a machine.',
    };
}

describe('home', () => {
    test('testTheHomeIsThisMacsAlone', async () => {
        // Given - a home that holds the folder kept and its file a, and the engine handed it, over This Mac and dev
        const root = scratch('home');
        mkdirSync(join(root, keptFolder), { mode: 0o700 });
        writeFileSync(join(root, keptFile), 'a', { mode: 0o600 });
        const core = over(
            {
                home: {
                    files: async () => {
                        const told = await doorOf(root);
                        if ('refused' in told) {
                            throw new Error(told.refused);
                        }
                        return await told.local.files(root);
                    },
                    path: root,
                },
                started: { pid: 0, since: '', socket: '' },
            },
            {
                fleet: () => ({
                    locate: async (_context, name) => {
                        if (name !== thisMac && name !== 'dev') {
                            throw noMachine.of(name);
                        }
                        return await Promise.resolve(name);
                    },
                    names: async () => await Promise.resolve([thisMac, 'dev']),
                }),
            },
            homing(root),
        );
        const { run } = await opened(core);

        // When - the part reads the home of This Mac, then of dev
        const mac = await run('homing', 'read', '--on', thisMac);
        const [exit, answered, refused] = await run('homing', 'read', '--on', 'dev');

        // Then - This Mac's is its home, holding kept and its file a alone; dev's is its own commands, never This Mac's
        expect(mac).toStrictEqual([
            0,
            '{"holds":true,"below":"kept/a","reads":"a","other":false}',
            '',
        ]);
        expect([
            exit === 0,
            answered,
            refused.startsWith('extension.no-home'),
            refused.includes('kept/a'),
        ]).toStrictEqual([false, '', false, false]);
    });

    test('a home that is not handed never sends its owner to This Mac', () => {
        // Given - the refusal of a machine whose home is not handed
        const { repair } = homeless;

        // Then - it says to look at the machine itself, since the same act on This Mac would change its files
        expect(repair).toBe(
            'check that the machine is running, or reach its files by a command run there',
        );
    });
});
