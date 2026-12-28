import { example } from '@spwn/extensions/example';
import { settled, ubuntu } from '@spwn/test/double';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { thisMac } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { systemOf, systems } from '../../../__tests__/extensiontest/host/systems.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';

// value: what an error says, or the thing thrown as a text.
const messageOf = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

// value: how the proof ends: what its end says of the refusals it left unread, `settled` when it says nothing.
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
        // Given - a machine of the harness on each system
        const machines = systems.map((system) => newMachine('dev', example()).on(system));

        // When - on each, one run sets a key of the global file, and the next reads it back
        const answered = [];
        for (const machine of machines) {
            const set = await machine.run(
                background(),
                'git',
                'config',
                '--global',
                'user.name',
                'Ada',
            );
            const got = await machine.run(
                background(),
                'git',
                'config',
                '--global',
                '--get',
                'user.name',
            );
            answered.push([set, got, machine.ran]);
        }

        // Then - the set says nothing, the read says the key, and both runs are counted in order
        const each = [
            { exit: 0, output: '' },
            { exit: 0, output: 'Ada\n' },
            ['git config --global user.name Ada', 'git config --global --get user.name'],
        ];
        expect(answered).toStrictEqual([each, each]);
    });

    test('testAHomedMachineOnASystemHasThatFolderAsTheHomeItsModelsAnswerFrom: the home is the folder handed, and a file laid there is what the models read, whichever is said first', async () => {
        // Given - a folder holding a global git file, and a machine homed there on each system, in both orders
        const root = mkdtempSync(join(tmpdir(), 'extensiontest-homed-'));
        try {
            writeFileSync(join(root, '.gitconfig'), '[user]\n\tname = Ada\n', { mode: 0o600 });
            const machines = systems.flatMap((system) => [
                newMachine(thisMac, example()).on(system).homed(root),
                newMachine(thisMac, example()).homed(root).on(system),
            ]);

            // When - each machine is asked its home, then the key of its global file
            const answered = [];
            for (const machine of machines) {
                answered.push([
                    await machine.run(background(), 'printenv', 'HOME'),
                    await machine.run(
                        background(),
                        'git',
                        'config',
                        '--global',
                        '--get',
                        'user.name',
                    ),
                ]);
            }

            // Then - every machine names the folder as the home, and reads the file laid there
            const homed = [
                { exit: 0, output: `${root}\n` },
                { exit: 0, output: 'Ada\n' },
            ];
            expect(answered).toStrictEqual([homed, homed, homed, homed]);
        } finally {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('testAMachineOnASystemRefusesARunNoCaseHasSaid: a run no case has said is an error that names it, never an answer', async () => {
        // Given - a machine of the harness on Ubuntu
        const machine = newMachine('dev', example()).on(systemOf(ubuntu));

        // When - it is asked a program no case has said
        const [asked] = await Promise.allSettled([machine.run(background(), 'motd')]);
        const refused =
            asked.status === 'fulfilled'
                ? `answered ${JSON.stringify(asked.value)}`
                : messageOf(asked.reason);

        // Then - the run is refused in its sentence, and the proof's end names it though the proof caught it
        const unproven = 'nobody has proven what `motd` answers on ubuntu-24.04: add a case';
        expect([refused, ended()]).toStrictEqual([
            unproven,
            `a proof ended with 0 bin(s) never closed and 1 refusal(s) it never read: ${unproven}`,
        ]);
    });
});
