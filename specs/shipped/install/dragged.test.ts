import {
    chmodSync,
    cpSync,
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { channels } from '../../../packages/core/kernel/program/channels.ts';
import type { Channel } from '../../../packages/core/kernel/program/channels.ts';
import { wordsOf } from '../__setup__/words.ts';

const scripts = fileURLToPath(new URL('../../../scripts/install/', import.meta.url));
const inside = 'Contents/Resources/bin/spwn';
const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

function lay(path: string, body: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
    chmodSync(path, 0o755);
}

// value: a Mac in a folder of the proof: a home, and stand-ins for the programs of macOS the scripts run. `hdiutil`
// packs the folder it is given into the image it names, so a proof reads what the image would hold; `codesign` ends as
// the proof says.
type Mac = {
    readonly env: Readonly<Record<string, string>>;
    readonly home: string;
    readonly root: string;
};

function macOf(
    said: {
        readonly channel?: Channel;
        readonly signed?: boolean;
        readonly system?: string;
        readonly user?: string;
    } = {},
): Mac {
    const temporary = mkdtempSync(join(tmpdir(), 'spwn-dragged-'));
    const root = realpathSync(temporary);
    made.push(root);
    const home = join(root, 'home');
    const bin = join(root, 'bin');
    mkdirSync(join(home, 'Applications'), { recursive: true });
    const programs = {
        codesign: `exit ${said.signed === false ? 1 : 0}`,
        ditto: 'cp -R "$1" "$2"',
        hdiutil:
            'while [ $# -gt 1 ]; do [ "$1" = -srcfolder ] && from="$2"; shift; done; tar -cf "$1" -C "$from" .',
        id: `echo ${said.user ?? '501'}`,
        uname: `echo ${said.system ?? 'Darwin'}`,
    };
    for (const [name, body] of Object.entries(programs)) {
        lay(join(bin, name), `#!/bin/sh\n${body}\n`);
    }
    return {
        env: {
            ...wordsOf(said.channel ?? 'release'),
            HOME: home,
            PATH: `${bin}:/usr/bin:/bin`,
            TMPDIR: root,
        },
        home,
        root,
    };
}

function ran(mac: Mac, script: string, ...words: readonly string[]) {
    const run = Bun.spawnSync(['/bin/sh', join(scripts, script), ...words], {
        cwd: mac.root,
        env: { ...mac.env },
    });
    return { exit: run.exitCode, said: `${run.stdout.toString()}${run.stderr.toString()}` };
}

const there = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined;
const named: readonly Channel[] = ['release', 'next'];

describe('dragged', () => {
    test.each(named)(
        '%s: its image holds the app and the way to Applications, and once dragged its command is linked, the other channel kept',
        (channel) => {
            // Given - the app built, and the other channel installed in the home with its command
            const mac = macOf({ channel });
            const { app, leaf } = channels[channel];
            const other = channels[channel === 'next' ? 'release' : 'next'];
            const built = join(mac.root, 'built', `${app}.app`);
            lay(join(built, inside), channel);
            const theirs = join(mac.home, 'Applications', `${other.app}.app`, inside);
            lay(theirs, 'theirs');
            const bin = join(mac.home, '.local/bin');
            mkdirSync(bin, { recursive: true });
            symlinkSync(theirs, join(bin, other.leaf));

            // When - the image is made, the app dragged from it, and its command linked twice
            const image = join(mac.root, `${leaf}.dmg`);
            const imaged = ran(mac, 'image.sh', built, image);
            const opened = join(mac.root, 'opened');
            mkdirSync(opened);
            Bun.spawnSync(['tar', '-xf', image, '-C', opened]);
            const dragged = join(mac.home, 'Applications', `${app}.app`);
            cpSync(join(opened, `${app}.app`), dragged, { recursive: true });
            const links = [ran(mac, 'link.sh', dragged), ran(mac, 'link.sh', dragged)];

            // Then - the image leads to Applications, one link leads to the app, and the other channel's stands
            expect([imaged.exit, ...links.map(({ exit }) => exit)]).toStrictEqual([0, 0, 0]);
            const ways = [join(opened, 'Applications'), join(bin, leaf), join(bin, other.leaf)];
            expect(ways.map((way) => readlinkSync(way))).toStrictEqual([
                '/Applications',
                join(dragged, inside),
                theirs,
            ]);
            expect(readFileSync(theirs, 'utf8')).toBe('theirs');
            expect(links[1]?.said).toContain('already runs');
        },
    );

    test.each(['a file', 'a link to another program', 'a link that leads nowhere'])(
        'the command is not linked over %s at its name',
        (taken) => {
            // Given - the app dragged, and its command's name taken
            const mac = macOf();
            const app = join(mac.home, 'Applications/Spwn.app');
            lay(join(app, inside), 'command');
            const link = join(mac.home, '.local/bin/spwn');
            const target = join(mac.root, 'theirs');
            mkdirSync(dirname(link), { recursive: true });
            if (taken === 'a file') {
                lay(link, 'theirs');
            } else {
                symlinkSync(target, link);
            }
            if (taken === 'a link to another program') {
                lay(target, 'theirs');
            }

            // When - the command is linked
            const { exit, said } = ran(mac, 'link.sh', app);

            // Then - it is refused by its path, and what stood there stands
            expect(exit).toBe(1);
            expect(said).toContain(`${link} is already there`);
            expect(taken === 'a file' ? readFileSync(link, 'utf8') : readlinkSync(link)).toBe(
                taken === 'a file' ? 'theirs' : target,
            );
        },
    );

    test.each([
        { at: 'Volumes/Spwn/Spwn.app', says: 'is not where apps are kept' },
        { at: 'home/Applications/Other.app', says: 'is not the app of this channel' },
        { at: 'home/Applications/Spwn Next.app', says: 'is not the app of this channel' },
        { at: 'home/Applications/Spwn.app', empty: true, says: 'holds no command line' },
        { at: 'home/Applications/Spwn.app', says: 'never with sudo', user: '0' },
        { at: 'home/Applications/Spwn.app', says: 'runs on macOS alone', system: 'Linux' },
    ])('the command of $at is not linked: $says', ({ at, empty, says, system, user }) => {
        // Given - an app the case lays, on the Mac the case says
        const mac = macOf({
            ...(system === undefined ? {} : { system }),
            ...(user === undefined ? {} : { user }),
        });
        const app = join(mac.root, at);
        lay(join(app, empty === true ? 'Contents/Info.plist' : inside), 'command');

        // When - its command is linked
        const { exit, said } = ran(mac, 'link.sh', app);

        // Then - it is refused, saying why, and nothing is made in the home
        expect(exit).toBe(1);
        expect(said).toContain(says);
        expect(existsSync(join(mac.home, '.local'))).toBe(false);
    });

    test.each(['the app', 'the folder of the apps'])(
        'the command is not linked to an image through a link at %s',
        (linked) => {
            // Given - the app still on its image, reached from the home by a link
            const mac = macOf();
            const volume = join(mac.root, 'Volumes/Spwn');
            lay(join(volume, 'Spwn.app', inside), 'command');
            const own = join(mac.home, 'Applications');
            if (linked === 'the app') {
                symlinkSync(join(volume, 'Spwn.app'), join(own, 'Spwn.app'));
            } else {
                rmSync(own, { recursive: true });
                symlinkSync(volume, own);
            }

            // When - its command is linked, its path written with a slash at its end
            const { exit } = ran(mac, 'link.sh', `${join(own, 'Spwn.app')}/`);

            // Then - it is refused, and nothing is made in the home
            expect([exit, existsSync(join(mac.home, '.local'))]).toStrictEqual([1, false]);
        },
    );

    test('an app reached by a path that begins with a dash is linked as any other', () => {
        // Given - the app dragged, and its folder reached from the working folder by a name that begins with a dash
        const mac = macOf();
        const own = join(mac.home, 'Applications');
        lay(join(own, 'Spwn.app', inside), 'command');
        symlinkSync(own, join(mac.root, '-apps'));

        // When - its command is linked by that path
        const { exit } = ran(mac, 'link.sh', '-apps/Spwn.app');

        // Then - the link leads to the app where it is
        expect([exit, readlinkSync(join(mac.home, '.local/bin/spwn'))]).toStrictEqual([
            0,
            join(own, 'Spwn.app', inside),
        ]);
    });

    test('an image whose name begins with a dash is made where it is asked, and nothing is left beside it', () => {
        // Given - the app built, in the folder the script is run from
        const mac = macOf();
        lay(join(mac.root, 'built/Spwn.app', inside), 'command');

        // When - the image is asked by that name
        const { exit } = ran(mac, 'image.sh', 'built/Spwn.app/', '-p.dmg');

        // Then - it stands there, and nothing else was left
        expect([exit, readdirSync(mac.root).toSorted()]).toStrictEqual([
            0,
            ['-p.dmg', 'bin', 'built', 'home'],
        ]);
    });

    test.each([
        { says: 'does not hold', signed: false, to: 'Spwn.dmg' },
        { says: 'is already there', taken: true, to: 'Spwn.dmg' },
        { says: 'does not end in .dmg', to: 'Spwn.zip' },
        { says: 'on macOS alone', system: 'Linux', to: 'Spwn.dmg' },
    ])('no image is made: $says', ({ says, signed, system, taken, to }) => {
        // Given - the app built, and what the case says
        const mac = macOf({
            ...(signed === undefined ? {} : { signed }),
            ...(system === undefined ? {} : { system }),
        });
        const built = join(mac.root, 'built/Spwn.app');
        lay(join(built, inside), 'command');
        const image = join(mac.root, to);
        if (taken === true) {
            writeFileSync(image, 'theirs');
        }

        // When - the image is asked
        const { exit, said } = ran(mac, 'image.sh', built, image);

        // Then - it is refused, saying why, and what stood at its name stands
        expect(exit).toBe(1);
        expect(said).toContain(says);
        expect([there(image), taken === true && readFileSync(image, 'utf8')]).toStrictEqual([
            taken === true,
            taken === true && 'theirs',
        ]);
    });
});
