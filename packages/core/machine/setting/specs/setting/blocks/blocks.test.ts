import { settled } from '@spwn/test/double';

import { filesAt } from '../../../../../engine/__tests__/extensiontest/home.ts';
import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { Block } from '../../../../../plugin/block.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import {
    doorOf,
    folder,
    key,
    loosen,
    modeOf,
    motd,
    othersWrite,
    overwrite,
    painted,
    publicKey,
    read,
    seed,
    tree,
    wallpaper,
} from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

// value: values that read, and refuse to keep a value while they are told to.
class Refusing extends Store {
    refuses = true;

    override readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        if (this.refuses) {
            throw new Error('the disk is full');
        }
        await this.kept.set(machine, name, value);
    };

    readonly kept = new Store();

    override readonly get = async (
        machine: string,
        name: string,
    ): Promise<readonly [string, boolean]> => await this.kept.get(machine, name);
}

// value: a setting that writes its value in two files, the owner's greeting first, then his keys.
const pair = new Effect({
    blocks: (value) => [
        new Block({ comment: '#', file: '.motd', lines: [value], mode: 0o600 }),
        new Block({ comment: '#', file: '.ssh/authorized_keys', lines: [value], mode: 0o600 }),
    ],
    name: 'pair',
    summary: 'The words of the greeting and of the keys.',
});

// value: a setting whose block would make a file every user may read.
const open = new Effect({
    blocks: (value) => [new Block({ comment: '#', file: '.open', lines: [value], mode: 0o644 })],
    name: 'open',
    summary: 'A file open to all.',
});

function block(byte: number): string {
    return `# >>> spwn setting key >>>\n${publicKey(byte)}\n# <<< spwn setting key <<<\n`;
}

describe('blocks', () => {
    afterEach(settled);

    test("testTheOwnersLinesAroundTheBlockStayTheSameBytes: the owner's lines around the block stay, and taken back the file is his", async () => {
        // Given - the owner's keys, with a block Spwn wrote between his lines, and its value kept
        const before = `# the owner's own keys\n${publicKey(1)}\n`;
        const after = `# added by hand, later\n${publicKey(2)}\n`;
        const home = seed({ '.ssh/authorized_keys': before + block(3) + after });
        const store = new Store();
        await store.set('dev', 'key', publicKey(3));
        const dev = newMachine('dev', over(store, store, doorOf(home), [key]));

        // When - another key is set, then the setting taken back
        const set = await dev.command('settings', 'set', '--on', 'dev', 'key', publicKey(4));
        const replaced = read(home, '.ssh/authorized_keys');
        const unset = await dev.command('settings', 'unset', '--on', 'dev', 'key', '--yes');

        // Then - only the block changed, and taken back the file is his bytes with his mode
        expect([set[0], replaced[0], unset[0], read(home, '.ssh/authorized_keys')]).toStrictEqual([
            0,
            before + block(4) + after,
            0,
            [before + after, 0o600],
        ]);
    });

    test('testAKeyIsWrittenClosedAndOnlyThroughTheDoor: a file made is closed, a loose folder refuses, an edited block is left', async () => {
        // Given - a fresh home, and one whose `.ssh` others may write
        const fresh = folder();
        const loose = seed({ '.ssh/known_hosts': 'dev ssh-ed25519 AAAA\n' });
        loosen(loose, '.ssh');
        const homes = new Map([
            ['dev', fresh],
            ['lab', loose],
        ]);
        const doors = async (
            _context: unknown,
            machine: { readonly name: () => string },
        ): Promise<Files> => await filesAt(homes.get(machine.name()) ?? '');
        const store = new Store();
        const kept = over(store, store, doors, [key]);
        const dev = newMachine('dev', kept);
        const lab = newMachine('lab', kept);

        // When - a key is set on each, then the block edited by the owner and the key taken back
        const set = await dev.command('settings', 'set', '--on', 'dev', 'key', publicKey(5));
        const made = [modeOf(fresh, '.ssh/authorized_keys'), othersWrite(fresh, '.ssh')];
        const seen = tree(loose);
        const refused = await lab.command('settings', 'set', '--on', 'lab', 'key', publicKey(5));
        const labKept = await store.get('lab', 'key');
        const [mine] = read(fresh, '.ssh/authorized_keys');
        overwrite(fresh, '.ssh/authorized_keys', mine.replace('owner@mac', 'edited@mac'));
        const unset = await dev.command('settings', 'unset', '--on', 'dev', 'key', '--yes');

        // Then - the file is closed, the loose folder refused with nothing written, and the edited block left and said
        expect([
            set[0],
            made,
            refused[0],
            refused[2].startsWith('settings.not-applied: key: .ssh/authorized_keys: '),
            tree(loose),
            labKept[1],
            unset,
            read(fresh, '.ssh/authorized_keys')[0].includes('edited@mac'),
        ]).toStrictEqual([
            0,
            [0o600, false],
            1,
            true,
            seen,
            false,
            [
                0,
                '{"machine":"dev","name":"key","effect":"leave the block of .ssh/authorized_keys, which the owner edited, so what it holds still works"}\n',
                '',
            ],
            true,
        ]);
    });

    test('testABlockWhoseValueIsNotKeptIsTakenBack: a block whose value is not kept is put back, and the next set writes it whole', async () => {
        // Given - the owner's greeting, and values that refuse to keep
        const his = "# the owner's greeting\nhello\n";
        const home = seed({ '.motd': his });
        const store = new Refusing();
        const dev = newMachine('dev', over(store, store, doorOf(home), [motd]));

        // When - a value is set while it cannot be kept, then once it can
        const first = await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');
        const left = read(home, '.motd')[0];
        store.refuses = false;
        const second = await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');

        // Then - the file was put back, and the retry wrote the block as on a file that never held one
        expect([first[0], first[2], left, second[0], read(home, '.motd')[0]]).toStrictEqual([
            1,
            'settings.store-failed: motd: the disk is full',
            his,
            0,
            `${his}# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n`,
        ]);
    });

    test('testAWriteThatFailsPutsBackTheFilesWrittenBeforeIt: the second block refused by the door, the first file is his again', async () => {
        // Given - the owner's greeting, and a `.ssh` others may write, under a setting that writes a block in each
        const his = "# the owner's greeting\nhello\n";
        const home = seed({ '.motd': his, '.ssh/known_hosts': 'dev ssh-ed25519 AAAA\n' });
        loosen(home, '.ssh');
        const store = new Store();
        const dev = newMachine('dev', over(store, store, doorOf(home), [pair]));

        // When - a value is set
        const [exit, , refused] = await dev.command('settings', 'set', '--on', 'dev', 'pair', 'hi');
        const [, kept] = await store.get('dev', 'pair');

        // Then - it is refused at the second file, and the first holds the owner's bytes again, its value not kept
        expect([
            exit,
            refused.startsWith('settings.not-applied: pair: .ssh/authorized_keys: '),
            read(home, '.motd')[0],
            kept,
        ]).toStrictEqual([1, true, his, false]);
    });

    test('testABlockOfAnUnsoundFileIsRefusedBeforeAnythingIsWritten: a block whose file others may read refuses the value', async () => {
        // Given - a fresh home, under a setting whose block makes a file others may read
        const home = folder();
        const store = new Store();
        const dev = newMachine('dev', over(store, store, doorOf(home), [open]));

        // When - a value is set
        const said = await dev.command('settings', 'set', '--on', 'dev', 'open', 'hi');
        const [, kept] = await store.get('dev', 'open');

        // Then - it is refused for its mode, nothing is written and the value is not kept
        expect([said, tree(home), kept]).toStrictEqual([
            [
                1,
                '',
                "settings.not-applied: open: its file .open takes the mode 644, and a file a setting makes is its user's to read and write alone",
            ],
            {},
            false,
        ]);
    });

    test('testThisMacsHomeIsUntouchedBeforeTheSwap: a setting by steps or by blocks is refused on This Mac, and its home stays', async () => {
        // Given - This Mac's home with the owner's configuration of git and his keys
        const home = seed({
            '.gitconfig': '[user]\n\tname = Owner\n',
            '.ssh/authorized_keys': `${publicKey(6)}\n`,
        });
        const seen = tree(home);
        const store = new Store();
        const mac = painted(thisMac, over(store, store, doorOf(home), [wallpaper, key]));

        // When - a setting by steps and one by blocks are set there
        const refused = [
            await mac.command('settings', 'set', '--on', thisMac, 'wallpaper', 'blue'),
            await mac.command('settings', 'set', '--on', thisMac, 'key', publicKey(7)),
        ];

        // Then - each is refused, nothing ran, and every file is the same bytes with the same mode
        expect([refused, mac.ran, tree(home)]).toStrictEqual([
            [
                [2, '', 'settings.not-here-yet: wallpaper'],
                [2, '', 'settings.not-here-yet: key'],
            ],
            [],
            seen,
        ]);
    });
});
