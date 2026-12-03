import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { thisMac } from '../../../extension/machine.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { fleet, released } from '../__setup__/machines.ts';

const core = join(import.meta.dir, '../../..');

function filesUnder(folder: string): readonly string[] {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
        .map((entry) => join(entry.parentPath, entry.name));
}

afterEach(settled);

describe('seams', () => {
    afterEach(released);

    test('the vault delivery is handed to no brick: no file of the Machine space and not core.ts names it', () => {
        // Given - every source of the Machine space, and the file that composes it
        const files = [...filesUnder(join(core, 'machine')), join(core, 'core.ts')];

        // Then - none names deliver
        expect(
            files.filter((file) => /\bdeliver\b/u.test(readFileSync(file, 'utf8'))),
        ).toStrictEqual([]);
    });

    test('the composition never sets the journal keep of the engine: only a proof keeps an ended act', () => {
        // Given - the file that composes the core
        const source = readFileSync(join(core, 'core.ts'), 'utf8');

        // Then - it names no keep
        expect(/\bkeep\b/u.test(source)).toBe(false);
    });

    test('the hypervisor is opened behind the marker alone: with none, machines.list is machine.unmarked and tart is never run, though a guest stands there', async () => {
        // Given - the composed core over a home with no marker, whose tart holds a running guest
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - the machines are listed
        const [exit, , refused] = await on.run('machines', 'list');

        // Then - refused for the marker, `tart` never run and its folder never opened
        expect([
            exit,
            refused.includes('machine.unmarked'),
            on.asked,
            on.spied.folders,
        ]).toStrictEqual([1, true, [], []]);
    });

    test('the images are opened behind the marker too: with none, images.list is machine.unmarked and tart is never run', async () => {
        // Given - the composed core over a home with no marker, whose tart holds a running guest
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - the images are listed
        const [exit, , refused] = await on.run('images', 'list');

        // Then - refused for the marker, `tart` never run and its folder never opened
        expect([
            exit,
            refused.includes('machine.unmarked'),
            on.asked,
            on.spied.folders,
        ]).toStrictEqual([1, true, [], []]);
    });

    test("the name the first run keeps is the one a call confirmed on This Mac is matched against: the core hands the engine setup's `here`", async () => {
        // Given - the composed core, This Mac named `studio` by its first run
        const on = await fleet([{ name: 'dev', running: true }]);
        const [named] = await on.run('init', '--name', 'studio', '--yes');

        // When - a setting of This Mac is unset, confirmed by that name, then by This Mac's own words
        const byName = await on.run('settings', 'unset', 'editor', '--on', thisMac, '--confirm', 'studio');
        const byWords = await on.run('settings', 'unset', 'editor', '--on', thisMac, '--confirm', thisMac);

        // Then - the name passes the confirmation; the words of This Mac do not
        expect([named, byName, byWords]).toStrictEqual([0, [], []]);
    });

    test('the first run makes the folders of data below the home, through the door the grounds open on the home alone, and keeps the name', async () => {
        // Given - the composed core
        const on = await fleet([{ name: 'dev', running: true }]);

        // When - the first run names This Mac
        const told = await on.run('init', '--name', 'studio', '--yes');

        // Then - its folders made below the home, the one door opened on the home, the name kept
        expect([
            told[0],
            on.spied.folders,
            ['', 'vms', 'sources'].map((below) => existsSync(join(on.home, leaf, below))),
            (await on.rows()).filter((row) => JSON.stringify(row).includes('studio')).length,
        ]).toStrictEqual([0, [on.home], [true, true, true], 1]);
    });

    test('a first run whose home is the root of the disk is refused setup.no-home, and no folder is opened', async () => {
        // Given - the composed core whose grounds say the home is /
        const on = await fleet([{ name: 'dev', running: true }], { home: '/' });

        // When - the first run names This Mac
        const [exit, , refused] = await on.run('init', '--name', 'studio', '--yes');

        // Then - refused for the home, nothing opened
        expect([exit, refused.startsWith('setup.no-home'), on.spied.folders]).toStrictEqual([1, true, []]);
    });

    test("every machine is reached as its user admin, never as root: the owner's ssh files name admin, and the core's dial of a guest's sshd logs in as admin", async () => {
        // Given - the composed core behind the marker, and the file that composes it
        const on = await fleet([{ name: 'dev', running: true }]);
        const source = readFileSync(join(core, 'core.ts'), 'utf8');

        // When - the core opens, spelling the owner's ssh files
        await on.core.open(background());
        const config = readFileSync(join(on.state, 'ssh', 'config'), 'utf8');

        // Then - the user of every machine is admin, and the one login the core dials guests with is admin
        expect([
            /^\s*User admin$/mu.test(config),
            /\bUser root\b/u.test(config),
            /const guestLogin = \{ most: \d[\d_]*, user: 'admin' \};/u.test(source),
            /\broot\b.*user|user:\s*'root'/u.test(source),
        ]).toStrictEqual([true, false, true, false]);
    });

    test('in a home with no marker the engine has no machine of its own: nothing needs the owner, and opening spells no ssh file, as the oracle on a Mac whose machines are not its own', async () => {
        // Given - the composed core over a home with no marker
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - the core opens, then the needs are listed
        await on.core.open(background());
        const needs = await on.run('needs', 'list');

        // Then - no need and no machine counted, no ssh file in the state folder, `tart` never run
        expect(needs).toStrictEqual([0, '{"needs":[],"counts":[]}', '']);
        expect([existsSync(join(on.state, 'ssh')), on.asked]).toStrictEqual([false, []]);
    });

    test('the core opens by spelling the ssh files of this Mac in the state folder, before any part opens', async () => {
        // Given - the composed core behind the marker, over a state folder that holds no ssh files
        const on = await fleet([{ name: 'dev', running: true }]);

        // When - the core opens
        await on.core.open(background());

        // Then - the state folder holds the ssh files the owner's ssh reaches the machines through
        expect(readdirSync(join(on.state, 'ssh')).toSorted()).toStrictEqual([
            'config',
            'device.pub',
            'included',
            'known_hosts',
        ]);
    });
});
