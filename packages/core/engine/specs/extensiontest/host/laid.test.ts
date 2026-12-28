import { example } from '@spwn/extensions/example';
import { settled, ubuntu } from '@spwn/test/double';
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { thisMac } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { laid, ownerOf } from '../../../__tests__/extensiontest/home.ts';
import { systemOf, systems } from '../../../__tests__/extensiontest/host/systems.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';

const folders: string[] = [];

function folder(): string {
    const root = mkdtempSync(join(tmpdir(), 'extensiontest-laid-'));
    folders.push(root);
    return root;
}

function attempt<T>(act: () => T): string | T {
    try {
        return act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('laid', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of folders.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('a homed machine on a system runs in its home: a path it is given is read from that folder', async () => {
        // Given - a folder holding one file, and a machine homed there on each system
        const root = folder();
        writeFileSync(join(root, 'blob'), 'x');
        const machines = systems.map((system) =>
            newMachine(thisMac, example()).on(system).homed(root),
        );

        // When - each is asked the size of that file by its bare name
        const answered = [];
        for (const machine of machines) {
            answered.push(await machine.run(background(), 'du', '-skPx', 'blob'));
        }

        // Then - the file is found where the machine runs, one block of 4 KiB
        const sized = { exit: 0, output: '4\tblob\n' };
        expect(answered).toStrictEqual([sized, sized]);
    });

    test('a file of the folder keeps its mode when it is laid under the home, as the disk holds it', async () => {
        // Given - a folder holding two files of two modes, and a machine homed there on Ubuntu
        const root = folder();
        writeFileSync(join(root, '.gitconfig'), '[user]\n\tname = Ada\n');
        writeFileSync(join(root, 'notes'), 'today');
        chmodSync(join(root, '.gitconfig'), 0o600);
        chmodSync(join(root, 'notes'), 0o640);
        const machine = newMachine(thisMac, example()).on(systemOf(ubuntu)).homed(root);

        // When - it is asked the mode of each
        const modes = [
            await machine.run(background(), 'stat', '-c', '%a', '.gitconfig'),
            await machine.run(background(), 'stat', '-c', '%a', 'notes'),
        ];

        // Then - each has the mode the disk gave it, not the one the machine's user would have made
        expect(modes).toStrictEqual([
            { exit: 0, output: '600\n' },
            { exit: 0, output: '640\n' },
        ]);
    });

    test('the owner of a file is none for the machine user, root for root, and a refusal for any other user', () => {
        // Given - a machine whose user is 501
        const self = 501;

        // When - the owner is read for a file of that user, of root, and of another user
        const owners = [
            attempt(() => ownerOf('a', self, self)),
            attempt(() => ownerOf('a', 0, self)),
            attempt(() => ownerOf('a', 502, self)),
        ];

        // Then - the machine's user has none of its own, root is root, and any other is refused
        expect(owners).toStrictEqual([
            undefined,
            'root',
            'a: owned by the user 502, whom the machine has no account for',
        ]);
    });

    test('a folder is laid with its files, their modes and their owners, and a link in it is refused as no model reads one', () => {
        // Given - a folder holding a file of mode 0600
        const root = folder();
        writeFileSync(join(root, '.gitconfig'), 'kept');
        chmodSync(join(root, '.gitconfig'), 0o600);
        const me = process.getuid?.() ?? 0;

        // When - it is laid for the user it belongs to, for another user, and with a link beside the file
        const mine = laid(root, me);
        const other = attempt(() => laid(root, me + 1));
        symlinkSync('.gitconfig', join(root, 'alias'));
        const linked = attempt(() => laid(root, me));

        // Then - the file keeps its mode and has no owner of its own, one of root's is root's, any other is refused, and a link is refused
        expect([mine, other, linked]).toStrictEqual([
            { '.gitconfig': { content: 'kept', mode: 0o600 } },
            me === 0
                ? { '.gitconfig': { content: 'kept', mode: 0o600, owner: 'root' } }
                : `.gitconfig: owned by the user ${String(me)}, whom the machine has no account for`,
            'alias: a link, which no model of the machine reads',
        ]);
    });
});
