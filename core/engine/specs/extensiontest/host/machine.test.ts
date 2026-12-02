import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, macos, settled, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { thisMac } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { example } from '../__fixtures__/example.ts';
import { newMachine } from './__setup__/machine.adapter.ts';
import type { System } from './__setup__/machine.adapter.ts';

// invariant: a system of the harness is a machine of the emulator composed at each boot, held to what real runs
// attested of the package; a ground moves its user's home to the folder it names and lays its files there, and every
// other part of the account is the system's.
function systemOf(definition: SystemDefinition): System {
    return {
        boot: (ground) => {
            const seeds =
                ground === undefined
                    ? []
                    : [
                          defineSeed({
                              files: ground.files,
                              states: {
                                  accounts: {
                                      home: ground.home,
                                      uid: definition.ground.uid ?? 0,
                                      users: definition.ground.users ?? [],
                                  },
                              },
                          }),
                      ];
            const machine = composeMachine(definition, { data: packageData(), seeds });
            return { run: (argv) => machine.run({ argv }) };
        },
        name: definition.name,
    };
}

const systems = [systemOf(ubuntu), systemOf(macos)];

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
        const refused = await machine.run(background(), 'motd').then(
            (ran) => `answered ${JSON.stringify(ran)}`,
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - the run is refused in its sentence, and the proof's end names it though the proof caught it
        const unproven = 'nobody has proven what `motd` answers on ubuntu-24.04: add a case';
        expect([refused, ended()]).toStrictEqual([
            unproven,
            `a proof ended with 0 world(s) never closed and 1 refusal(s) it never read: ${unproven}`,
        ]);
    });
});
