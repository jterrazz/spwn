import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { thisMac } from '../../../extension/machine.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const decoder = new TextDecoder();

afterEach(settled);

describe('seams', () => {
    afterEach(released);

    test(
        'the hypervisor is opened in every account, with no marker to make first: a home that holds nothing of Spwn lists the guest tart holds',
        openFleet,
    );

    test(
        "the name the first run keeps is the one a call confirmed on This Mac is matched against: the core hands the engine setup's `here`",
        confirmHere,
    );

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

    test(
        'there is no setup own, and no tree nor page carries a remedy for the machines',
        setupRemoved,
    );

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

    test('the SSH configuration connects to the started guest as admin', guestUser);

    test(
        'the core opens by spelling the ssh files of this Mac in the state folder, before any part opens',
        sshFiles,
    );
});

async function openFleet(): Promise<void> {
    // Given - an account has no Spwn files but its guest manager reports dev
    const on = await fleet([{ name: 'dev', running: true }]);

    // When - ask the newly opened fleet which guests exist
    const listed = await on.run('machines', 'list');
    const marker = existsSync(join(on.home, '.config', leaf, 'own-machines'));

    // Then - the running guest is listed without an ownership marker
    expect(listed).toStrictEqual([
        0,
        '{"machines":[{"id":"dev","name":"dev","state":"running","system":"linux"}]}',
        '',
    ]);
    expect(marker).toBe(false);
}

async function confirmHere(): Promise<void> {
    // Given - setup named the local host studio
    const on = await fleet([{ name: 'dev', running: true }]);
    const [named] = await on.run('setup', 'init', '--name', 'studio', '--yes');

    // When - submit a reviewed removal with the given name and with This Mac
    const apply = ['machinefile', 'apply', '--seen', '0000000000000000', '--remove', '--confirm'];
    const byName = await on.run(...apply, 'studio');
    const byWords = await on.run(...apply, thisMac);

    // Then - both confirmations reach the same local machine lookup
    expect([named, byName, byWords]).toStrictEqual([
        0,
        [2, '', `extension.no-machine: ${thisMac}`],
        [2, '', `extension.no-machine: ${thisMac}`],
    ]);
}

async function setupRemoved(): Promise<void> {
    // Given - a Mac with one running guest
    const on = await fleet([{ name: 'dev', running: true }], { mac: true });

    // When - try the retired command and read navigation and the machine page
    const own = await on.run('setup', 'own', '--yes');
    const [navigation, tree] = await on.run('navigation', 'read');
    const [read, page] = await on.run('pages', 'read', 'machine/dev');

    // Then - the command is unknown and neither working view suggests the retired action
    expect(own).toStrictEqual([2, '', 'command.unknown: setup own']);
    expect([navigation, read]).toStrictEqual([0, 0]);
    expect(tree).toContain('machine/dev');
    expect(page).toContain('dev');
    expect([tree, page].filter((view) => view.includes('setup.own'))).toStrictEqual([]);
}

async function guestUser(): Promise<void> {
    // Given - a stopped Linux guest and the local SSH configuration
    const on = await fleet([{ name: 'lab', running: false }], { guests: debian([]) });

    // When - start lab and read the connection settings written for it
    const [exit, , error] = await on.run('machines', 'start', 'lab');
    await on.core.open(background());
    const config = readFileSync(join(on.state, 'ssh', 'config'), 'utf8');
    const logins = config
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => /^(?:Host|User)\s/iu.test(line));

    // Then - the account belongs to lab, with no fallback user for other hosts
    expect([exit, error, logins]).toStrictEqual([0, '', ['Host lab', 'User admin', 'Host *']]);
}

async function sshFiles(): Promise<void> {
    // Given - a fresh fleet with a running guest
    const on = await fleet([{ name: 'dev', running: true }]);

    await on.core.open(background());

    // Then - the engine creates the complete SSH file set under its private state folder
    expect(readdirSync(join(on.state, 'ssh')).toSorted()).toStrictEqual([
        'config',
        'device.pub',
        'included',
        'known_hosts',
    ]);
}
