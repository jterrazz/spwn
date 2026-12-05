import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { thisMac } from '../../../extension/machine.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const core = join(import.meta.dir, '../../..');

const decoder = new TextDecoder();

// value: the marker of the account whose engine runs machines of its own, from the home.
const marker = `.config/${leaf}/own-machines`;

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
        const [named] = await on.run('setup', 'init', '--name', 'studio', '--yes');

        // When - an apply on This Mac that removes is confirmed by that name, then by This Mac's own words
        const apply = [
            'machinefile',
            'apply',
            '--seen',
            '0000000000000000',
            '--remove',
            '--confirm',
        ];
        const byName = await on.run(...apply, 'studio');
        const byWords = await on.run(...apply, thisMac);

        // Then - the name passes the confirmation, to the fleet that holds no This Mac; the words of This Mac do not
        expect([named, byName, byWords]).toStrictEqual([
            0,
            [2, '', `extension.no-machine: ${thisMac}`],
            [2, '', `confirmation.mismatch: ${thisMac}`],
        ]);
    });

    test("the first run makes the folders of data below the account's home, never below /, through the door the grounds open on that home alone, and keeps the name", async () => {
        // Given - the composed core
        const on = await fleet([{ name: 'dev', running: true }]);

        // When - the first run names This Mac
        const told = await on.run('setup', 'init', '--name', 'studio', '--yes');

        // Then - its folders said and made below the home, the one door opened on the home, the name kept
        const rows = await on.rows();
        expect([
            told,
            on.spied.folders,
            ['', 'vms', 'sources'].map((below) => existsSync(join(on.home, leaf, below))),
            rows.filter((row) => decoder.decode(row.document).includes('"studio"')).length,
        ]).toStrictEqual([
            [
                0,
                `{"name":"studio","folders":["~/${leaf}","~/${leaf}/vms","~/${leaf}/sources"]}`,
                '',
            ],
            [on.home],
            [true, true, true],
            1,
        ]);
    });

    test('setup own makes the marker through the door the grounds open on the home alone, once (QA-FIX-8 ruling)', async () => {
        // Given - the composed core over a home with no marker
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - setup own is asked with the yes
        const told = await on.run('setup', 'own', '--yes');

        // Then - the marker made, the door opened on the home once and on nothing else
        expect([told, on.spied.folders, existsSync(join(on.home, marker))]).toStrictEqual([
            [0, `{"marker":"~/${marker}","made":true}`, ''],
            [on.home],
            true,
        ]);
    });

    test("an unmarked home's tree and pages carry the remedy setup.own, which asks a yes; once it ran, none (QA-FIX-8 ruling)", async () => {
        // Given - the composed core on a Mac, over a home with no marker
        const on = await fleet([{ name: 'dev', running: true }], { mac: true, unmarked: true });
        const remedy =
            '"remedy":{"kind":"call","asks":{"kind":"yes"},"call":"setup.own","label":"Set up this Mac","weight":"primary"}';

        // When - the tree and the page of a machine are read, setup own is asked with the yes, and the tree read again
        const [, tree] = await on.run('navigation', 'read');
        const [, page] = await on.run('pages', 'read', 'machine/dev');
        const [owned] = await on.run('setup', 'own', '--yes');
        const [, after] = await on.run('navigation', 'read');

        // Then - the tree's group of the machines and the page carry the remedy; after the call, neither
        expect([
            tree.includes(remedy),
            page.includes(remedy),
            owned,
            after.includes('remedy'),
        ]).toStrictEqual([true, true, 0, false]);
    });

    test('on a Mac its first run named, This Mac is listed, put in the tree and in the Overview by that name, This Mac kept as its address and kind (F3)', async () => {
        // Given - the composed core on a Mac, beside dev, This Mac named `studio` by its first run
        const on = await fleet([{ name: 'dev', running: true }], { mac: true });
        const [, before] = await on.run('machines', 'list');
        await on.run('setup', 'init', '--name', 'studio', '--yes');

        // When - the machines are listed, the tree read, and the Overview of every machine read
        const [, listed] = await on.run('machines', 'list');
        const [, tree] = await on.run('navigation', 'read');
        const [, overview] = await on.run('pages', 'read', 'machine/overview');

        // Then - before a name, This Mac as it was; after, its title, its entry and its row say studio and open This Mac
        const entry = `{"label":"studio","mark":"mac","nested":false,"page":"machine/${thisMac}"}`;
        const first = (said: string): unknown =>
            (JSON.parse(said) as { readonly machines: readonly unknown[] }).machines[0];
        expect([first(before), first(listed)]).toStrictEqual([
            { kind: 'this-mac', name: thisMac, state: 'running' },
            { kind: 'this-mac', name: thisMac, state: 'running', title: 'studio' },
        ]);
        expect([
            tree.includes(`"entries":[${entry},`),
            overview.includes(
                `"label":"studio","mark":"mac","nested":false,"opens":"machine/${thisMac}"`,
            ),
        ]).toStrictEqual([true, true]);
    });

    test("every machine is reached as its user admin, never as root: the owner's ssh files name admin, and the core's dial of a guest's sshd logs in as admin", async () => {
        // Given - the composed core behind the marker over lab, which a Debian guest boots, and the file that composes it
        const on = await fleet([{ name: 'lab', running: false }], { guests: debian([]) });
        const source = readFileSync(join(core, 'core.ts'), 'utf8');

        // When - lab is started, pinning its host key, then the core opens, spelling the owner's ssh files
        await on.run('machines', 'start', 'lab');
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

    test('in a home with no marker a machine named is none of its own: the beat and a lookup by name answer extension.no-machine, as the oracle does, and tart is never run', async () => {
        // Given - the composed core with the specimen over a home with no marker, whose tart holds a running guest
        const on = await fleet([{ name: 'dev', running: true }], {
            extensions: [example()],
            unmarked: true,
        });

        // When - dev is beaten, then read by the specimen, which looks it up by its name
        const beat = await on.run('engine', 'beat', 'dev');
        const read = await on.run('example', 'read', '--on', 'dev');

        // Then - both say no machine of that name, and `tart` never ran
        expect([beat, read, on.asked]).toStrictEqual([
            [2, '', 'extension.no-machine: dev'],
            [2, '', 'extension.no-machine: dev'],
            [],
        ]);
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
