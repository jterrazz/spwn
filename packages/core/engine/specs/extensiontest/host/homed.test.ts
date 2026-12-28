import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Extension } from '../../../../extension/extension.ts';
import { homeFiles, hostFiles, runAsRoot } from '../../../../extension/extension.ts';
import type { AdminPlan } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { writes } from '../../../../extension/vocabulary.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { scoped } from '../../../host/host.ts';

const tidy: AdminPlan = {
    does: [
        writes('tidy up', ['tidy', 'up']).asRoot(),
        writes('tidy more', ['tidy', 'more']).asRoot(),
    ],
    name: 'tidy',
    undo: [writes('untidy', ['untidy']).asRoot()],
};

function shelving(): Extension {
    return {
        admin: [tidy],
        grants: [hostFiles, homeFiles, runAsRoot],
        home: ['cache'],
        name: 'shelf',
        summary: 'A shelf of files.',
    };
}

const folders: string[] = [];

function homeOf(): string {
    const root = mkdtempSync(join(tmpdir(), 'extensiontest-door-'));
    folders.push(root);
    mkdirSync(join(root, 'cache'));
    writeFileSync(join(root, 'cache', 'a.txt'), 'kept');
    writeFileSync(join(root, 'cache', 'b.txt'), 'other');
    return root;
}

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('homed', () => {
    afterEach(() => {
        for (const folder of folders.splice(0)) {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    test('a homed machine reads and removes the plain files of its home through the one door of files, and says which programs are installed', async () => {
        // Given - a machine homed in a folder of two files, with one program installed
        const e = shelving();
        const root = homeOf();
        const machine = newMachine('mac', e).homed(root, '/usr/local/bin/tool');
        const handle = scoped(e, machine);

        // When - it reads one file, removes it, reads it again, and is asked of two programs
        const read = new TextDecoder().decode(await handle.read(background(), 'cache', 'a.txt'));
        await handle.remove(background(), 'cache', 'a.txt');
        const gone = existsSync(join(root, 'cache', 'a.txt'));
        const again = await said(handle.read(background(), 'cache', 'a.txt'));
        const there = await handle.installed(background(), '/usr/local/bin/tool');
        const absent = await handle.installed(background(), '/usr/bin/other');

        // Then - the file was read, is gone, is refused as no file, and only the program named is installed
        expect([read, gone, again.startsWith('system.no-file'), there, absent]).toStrictEqual([
            'kept',
            false,
            true,
            true,
            false,
        ]);
        expect(machine.ran).toStrictEqual([
            'read: cache/a.txt',
            'remove: cache/a.txt',
            'read: cache/a.txt',
        ]);
    });

    test('the home of a homed machine is held as the engine holds the home of This Mac', async () => {
        // Given - a machine homed in a folder of two files
        const e = shelving();
        const root = homeOf();
        const handle = scoped(e, newMachine(thisMac, e).homed(root));

        // When - its home is asked for its folders, its files, a folder to make and a whole path
        const home = await handle.home(background());
        const holds = [
            await home.holds(background(), 'cache'),
            await home.holds(background(), 'nowhere'),
        ];
        await home.make(background(), 'cache/new');
        const [bytes, found] = await home.read(background(), 'cache/b.txt');
        const within = await home.within(background(), join(root, 'cache', 'b.txt'));

        // Then - the folders are told, the folder is made on the disk, the file is read, and the path is cut below the home
        expect(holds).toStrictEqual([true, false]);
        expect(existsSync(join(root, 'cache', 'new'))).toBe(true);
        expect([new TextDecoder().decode(bytes), found]).toStrictEqual(['other', true]);
        expect(within).toStrictEqual(['cache/b.txt', true]);
    });

    test('a home that fails reads as a homed one does and fails every change with why', async () => {
        // Given - a machine homed in a folder whose disk is gone midway
        const e = shelving();
        const root = homeOf();
        const why = new Error('the disk is gone');
        const handle = scoped(e, newMachine(thisMac, e).homedFailing(root, why));

        // When - its home is read, and asked to make, to erase and to move
        const home = await handle.home(background());
        const holds = await home.holds(background(), 'cache');
        const [bytes] = await home.read(background(), 'cache/b.txt');
        const made = await said(home.make(background(), 'cache/new'));
        const erased = await said(home.erase(background(), 'cache'));
        const moved = await said(home.move(background(), 'cache', 'elsewhere'));

        // Then - the reads answer, every change says why, and nothing changed on the disk
        expect([holds, new TextDecoder().decode(bytes)]).toStrictEqual([true, 'other']);
        expect([made, erased, moved]).toStrictEqual([why.message, why.message, why.message]);
        expect([
            existsSync(join(root, 'cache', 'new')),
            existsSync(join(root, 'cache', 'a.txt')),
        ]).toStrictEqual([false, true]);
    });

    test('an admitting machine writes on its line each step asked, each command run as root and its end', async () => {
        // Given - a machine whose port of root answers every command exit 0
        const e = shelving();
        const machine = newMachine('mac', e).admitting(0);

        // When - a plan is asked, run, and ended
        const rooted = await scoped(e, machine).root(background(), 'tidy');
        await rooted.run(background());
        await rooted.end(background());

        // Then - the steps were asked first, the plan ran, its undo ran, and the authorization ended
        expect(machine.ran).toStrictEqual([
            'asked: tidy up',
            'asked: tidy more',
            'asked: untidy',
            'root: tidy up',
            'root: tidy more',
            'root: untidy',
            'ended',
        ]);
    });

    test('an admitting machine answers the exit it is told, and the plan stops at the first command that fails', async () => {
        // Given - a machine whose port of root answers every command exit 1
        const e = shelving();
        const machine = newMachine('mac', e).admitting(1);

        // When - a plan is asked and run, then ended
        const rooted = await scoped(e, machine).root(background(), 'tidy');
        const ran = await said(rooted.run(background()));
        const ended = await said(rooted.end(background()));

        // Then - the run says the first command failed and runs no more, and the undo fails the same way
        expect([ran, ended]).toStrictEqual([
            '`tidy up` answered exit 1',
            '`untidy` answered exit 1',
        ]);
        expect(machine.ran.slice(3)).toStrictEqual(['root: tidy up', 'root: untidy', 'ended']);
    });

    test('an admitting machine holds one plan at a time, as a host does, and refuses a second', async () => {
        // Given - a machine whose port of root holds a plan
        const e = shelving();
        const machine = newMachine('mac', e).admitting(0);
        const handle = scoped(e, machine);
        const first = await handle.root(background(), 'tidy');

        // When - a second plan is asked while the first holds, then once the first has ended
        const second = await said(handle.root(background(), 'tidy'));
        await first.end(background());
        const third = await said(handle.root(background(), 'tidy'));

        // Then - the second is refused, naming why, and the third is let through
        expect([second, third]).toStrictEqual([
            "a plan asked while another holds root: a host's port waits for it to end",
            'answered',
        ]);
    });

    test('a machine told no port of root refuses every plan, as a host does while no face draws its question', async () => {
        // Given - a machine of the harness with no port of root
        const e = shelving();
        const machine = newMachine('mac', e);

        // When - a plan it declares is asked
        const refused = await said(scoped(e, machine).root(background(), 'tidy'));

        // Then - the port refuses it as the owner's refusal, and nothing ran
        expect([refused.startsWith('system.root-refused'), machine.ran]).toStrictEqual([true, []]);
    });
});
