import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { settled } from '@spwn/test/double';

import { thisMac } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { example } from '../__fixtures__/example.ts';
import { newMachine } from './__setup__/machine.adapter.ts';
import { all, ubuntu } from './__setup__/systems.adapter.ts';

// value: how the proof ends: what its end says of the refusals it left unread, none when it says nothing.
function ended(): string {
    try {
        settled();
        return 'settled';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('machine', () => {
    afterEach(settled);

    test('testAMachineOnASystemAnswersWhatItsModelsSayFromTheStateItsRunsLeave: a key set by one run is the key the next run reads, on every system', async () => {
        for (const system of all()) {
            // Given - a machine of the harness on a system
            const machine = newMachine('dev', example()).on(system);

            // When - one run sets a key of the global file, and the next reads it back
            const set = await machine.run(background(), 'git', 'config', '--global', 'user.name', 'Ada');
            const got = await machine.run(background(), 'git', 'config', '--global', '--get', 'user.name');

            // Then - the set says nothing, the read says the key, and both runs are counted in order
            expect([system.name, set, got, machine.ran]).toStrictEqual([
                system.name,
                { exit: 0, output: '' },
                { exit: 0, output: 'Ada\n' },
                ['git config --global user.name Ada', 'git config --global --get user.name'],
            ]);
        }
    });

    test('testAHomedMachineOnASystemHasThatFolderAsTheHomeItsModelsAnswerFrom: the home is the folder handed, and a file laid there is what the models read, whichever is said first', async () => {
        for (const system of all()) {
            // Given - a folder holding a global git file, and a machine homed there on the system, in both orders
            const root = mkdtempSync(join(tmpdir(), 'extensiontest-homed-'));
            try {
                writeFileSync(join(root, '.gitconfig'), '[user]\n\tname = Ada\n', { mode: 0o600 });
                const machines = [
                    newMachine(thisMac, example()).on(system).homed(root),
                    newMachine(thisMac, example()).homed(root).on(system),
                ];

                // When - each machine is asked its home, then the key of its global file
                const answered = [];
                for (const machine of machines) {
                    answered.push([
                        await machine.run(background(), 'printenv', 'HOME'),
                        await machine.run(background(), 'git', 'config', '--global', '--get', 'user.name'),
                    ]);
                }

                // Then - both name the folder as the home, and read the file laid there
                const homed = [
                    { exit: 0, output: `${root}\n` },
                    { exit: 0, output: 'Ada\n' },
                ];
                expect([system.name, answered]).toStrictEqual([system.name, [homed, homed]]);
            } finally {
                rmSync(root, { force: true, recursive: true });
            }
        }
    });

    test('testAMachineOnASystemRefusesARunNoCaseHasSaid: a run no case has said is an error that names it, never an answer', async () => {
        // Given - a machine of the harness on Ubuntu
        const machine = newMachine('dev', example()).on(ubuntu());

        // When - it is asked a program no case has said
        const refused = await machine.run(background(), 'motd').then(
            (ran) => `answered ${JSON.stringify(ran)}`,
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - the run is refused in the sentence that names what would lift it, and the refusal fails the proof at
        // its end even though the proof caught it
        const unproven = 'nobody has proven what `motd` answers on ubuntu-24.04: add a case';
        expect([refused, ended()]).toStrictEqual([
            unproven,
            `a proof ended with 0 world(s) never closed and 1 refusal(s) it never read: ${unproven}`,
        ]);
    });
});
