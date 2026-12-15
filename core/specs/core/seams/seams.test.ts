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

    test('the hypervisor is opened in every account, with no marker to make first: a home that holds nothing of Spwn lists the guest tart holds (DECISIONS 2026-12-15, "no marker")', async () => {
        // Given - the composed core over a fresh home, whose tart holds a running guest
        const on = await fleet([{ name: 'dev', running: true }]);

        // When - the machines are listed
        const [exit, listed] = await on.run('machines', 'list');

        // Then - the guest is listed, and nothing of a marker was made
        expect([
            exit,
            listed.includes('"name":"dev"'),
            existsSync(join(on.home, '.config', leaf, 'own-machines')),
        ]).toStrictEqual([0, true, false]);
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

        // Then - the name and This Mac's own words both pass the confirmation, to the fleet that holds no This Mac
        // (E2E-FIX-A #12)
        expect([named, byName, byWords]).toStrictEqual([
            0,
            [2, '', `extension.no-machine: ${thisMac}`],
            [2, '', `extension.no-machine: ${thisMac}`],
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

    test('there is no setup own, and no tree nor page carries a remedy for the machines (DECISIONS 2026-12-15, "no marker")', async () => {
        // Given - the composed core on a Mac
        const on = await fleet([{ name: 'dev', running: true }], { mac: true });

        // When - setup own is asked, and the tree and the page of a machine are read
        const [owned, , refused] = await on.run('setup', 'own', '--yes');
        const [, tree] = await on.run('navigation', 'read');
        const [, page] = await on.run('pages', 'read', 'machine/dev');

        // Then - the command is unknown, and neither the tree nor the page names a remedy
        expect([
            owned,
            refused.length > 0,
            tree.includes('setup.own'),
            page.includes('setup.own'),
        ]).toStrictEqual([2, true, false, false]);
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
        expect([
            before.includes(`"name":"${thisMac}"`) && !before.includes('"title"'),
            listed.includes(`"name":"${thisMac}"`) && listed.includes('"title":"studio"'),
            tree.includes(`"entries":[${entry},`),
            overview.includes(
                `"label":"studio","mark":"mac","nested":false,"opens":"machine/${thisMac}"`,
            ),
        ]).toStrictEqual([true, true, true, true]);
    });

    test("every machine is reached as its user admin, never as root: the owner's ssh files name admin, and the core's dial of a guest's sshd logs in as admin", async () => {
        // Given - the composed core over lab, which a Debian guest boots, and the file that composes it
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

    test('the core opens by spelling the ssh files of this Mac in the state folder, before any part opens', async () => {
        // Given - the composed core over a state folder that holds no ssh files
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
