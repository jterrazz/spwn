import { createMachine, defineSeed, settled, slices, ubuntu } from '@spwn/test/double';
import type { Accounts, Clock } from '@spwn/test/double';

import { modelled } from '../../../double/src/modelled.ts';
import { refusal } from '../../../double/src/proof.ts';
import { packageData } from '../../__setup__/data.ts';

const data = packageData();

function named(program: string): string[] {
    return (
        modelled.find((found) => found.program === program)?.slices.map((slice) => slice.name) ?? []
    );
}

describe('shapes', () => {
    afterEach(settled);

    test('a run is its argv, its input and its caller, root running it behind sudo -n', () => {
        // Given - a machine, `true` run as its user, and run as root, which no case has run behind sudo
        const machine = createMachine(ubuntu, { data });
        const user = machine.run({ argv: ['true'], caller: 'user', stdin: '' }).exit;

        // Then - the user's run is answered, and the root run is refused as the run behind sudo it is
        expect([
            user,
            refusal(() => machine.run({ argv: ['true'], caller: 'root' })),
        ]).toStrictEqual([
            0,
            'nobody has proven what `sudo -n true` answers on ubuntu-24.04: add a case',
        ]);
    });

    test('a process is served by its program, its name and its variables', () => {
        // Given - a listener curl's cases start, served on a machine
        const machine = createMachine(ubuntu, { data });
        machine.serve({
            env: { ADDRESS: '127.0.0.1', PORT: '8080', STATUS: '200' },
            process: 'listening',
            program: 'curl',
        });

        // Then - the network slice holds it
        expect(machine.read(slices.network).listening).toStrictEqual([
            { address: '127.0.0.1', http: 200, port: 8080 },
        ]);
    });

    test('a seed lays a file as text, or with its mode and its owner at its clean path', () => {
        // Given - a seed of one file as text and one with its mode and owner, named with a slash too many
        const machine = createMachine(ubuntu, {
            data,
            seeds: [
                defineSeed({
                    files: {
                        'keys//held': { content: 'secret\n', mode: 0o600, owner: 'root' },
                        notes: 'kept\n',
                    },
                }),
            ],
        });
        const { fs } = machine.snapshot();

        // Then - both are laid, the second with its mode and its owner
        expect([
            fs.files['/home/admin/notes'],
            fs.files['/home/admin/keys/held'],
            fs.modes['/home/admin/keys/held'],
            fs.owners['/home/admin/keys/held'],
        ]).toStrictEqual(['kept\n', 'secret\n', 0o600, 'root']);
    });

    test("the package's slices are typed by their names, and date and systemctl answer through them", () => {
        // Given - the clock and the accounts of a fresh machine, read as the types the package names
        const machine = createMachine(ubuntu, { data });
        const clock: Clock = machine.read(slices.clock);
        const accounts: Accounts = machine.read(slices.accounts);

        // Then - they read as the system lays them, and date and systemctl declare the slices they answer through
        expect([clock.moment, accounts.home, named('date'), named('systemctl')]).toStrictEqual([
            '2026-11-30T14:02:00Z',
            '/home/admin',
            ['clock'],
            ['services'],
        ]);
    });

    test('the PATH face is curated: a world of a system, the guest it opens in, and what it leaves', async () => {
        // Given - every value the PATH face exports
        const face = await import('@spwn/test/shim');

        // Then - they are these
        expect(Object.keys(face).toSorted()).toStrictEqual([
            'guest',
            'guestMarker',
            'pinned',
            'unclosed',
            'world',
        ]);
    });
});
