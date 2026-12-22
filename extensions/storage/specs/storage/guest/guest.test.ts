import { newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { erase, free, homeless, move, usageOf } from '../../../contract/storage.ts';
import { storage } from '../../../extension.ts';
import { cleared, laid, npmHome, npmNow, npmSettled } from '../__setup__/homes.ts';

describe('guest', () => {
    afterEach(settled);

    afterAll(cleared);

    test('an erase on a virtual machine goes through the home its machine hands, the one door of its files, and runs no command of its own', async () => {
        // Given - a virtual machine whose home holds npm's folder
        const root = laid(npmHome);
        const dev = newMachine('dev', storage()).hosted().homed(root);

        // When - npm's data is erased there
        const [exit, answer, refused] = await dev.command(
            'storage',
            'erase',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );

        // Then - the folder went through the machine's home (plan amendments 158 (S3) and 159), and nothing ran
        expect([exit, answer, refused]).toStrictEqual([
            0,
            '{"machine":"dev","plugin":"npm","erased":[".npm"]}\n',
            '',
        ]);
        expect([existsSync(join(root, '.npm')), dev.ran]).toStrictEqual([false, []]);
    });

    test('a move on a virtual machine goes through the home its machine hands: its settings read, the place judged below its home, then the folder carried there', async () => {
        // Given - a virtual machine whose npm settings keep its cache at ~/.cache/npm and whose home still holds .npm
        const root = laid(npmSettled(npmHome));
        const dev = newMachine('dev', storage()).hosted().homed(root);

        // When - npm's folder is moved there
        const [exit, answer, refused] = await dev.command(
            'storage',
            'move',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );

        // Then - it landed where npm says, through the machine's home, and nothing ran
        expect([exit, answer, refused]).toStrictEqual([
            0,
            `{"machine":"dev","plugin":"npm","from":".npm","to":"${npmNow}"}\n`,
            '',
        ]);
        expect([
            readFileSync(join(root, npmNow, '_cacache', 'index'), 'utf8'),
            existsSync(join(root, '.npm')),
            dev.ran,
        ]).toStrictEqual(['index', false, []]);
    });

    test('a virtual machine whose home is not handed is refused before anything goes', async () => {
        // Given - a virtual machine the engine hands no home of
        const dev = newMachine('dev', storage()).hosted();

        // When - npm's data is erased and moved there
        const erased = await dev.command(
            'storage',
            'erase',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );
        const moved = await dev.command(
            'storage',
            'move',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );

        // Then - each refused in the words of a machine with no home, and nothing ran
        expect([erased[0], erased[2].startsWith('storage.no-home: dev')]).toStrictEqual([2, true]);
        expect([moved[0], moved[2].startsWith('storage.no-home: dev')]).toStrictEqual([2, true]);
        expect(dev.ran).toStrictEqual([]);
    });

    test('no refusal of storage sends the owner of a machine to This Mac', () => {
        // Given - every refusal the calls of storage declare
        const modes = [usageOf, free, erase, move].flatMap((call) => [...call.errors]);

        // Then - none names This Mac as the way out, and a home not opened says to look at the machine itself
        expect(modes.filter((mode) => mode.repair.includes('This Mac'))).toStrictEqual([]);
        expect([homeless.repair, homeless.when]).toStrictEqual([
            'check that the machine is running, then run it again',
            'the home of the machine could not be opened, so nothing changed',
        ]);
    });
});
