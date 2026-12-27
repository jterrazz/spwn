import { createHash } from 'node:crypto';
import {
    chmodSync,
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
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { channels } from '../../../packages/core/kernel/program/channels.ts';
import type { Channel } from '../../../packages/core/kernel/program/channels.ts';

const installer = fileURLToPath(new URL('../../../scripts/install/install.sh', import.meta.url));

// value: the folders the proofs made, taken away after each.
const made: string[] = [];

function folder(): string {
    const at = mkdtempSync(join(tmpdir(), 'spwn-install-'));
    made.push(at);
    return at;
}

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

function lay(path: string, body: string, mode: number): void {
    writeFileSync(path, body);
    chmodSync(path, mode);
}

// value: a Mac in a folder of the proof: a home of its own with another program's two links in `~/.local/bin`, the
// programs `uname`, `id` and `curl` it answers with, and a release page whose files lie in a folder, served by that
// `curl` alone; nothing is fetched, and nothing of the real home is reached.
// value: the commands another program laid in `~/.local/bin`, which an install leaves as they were.
const others = ['other', 'tool'];

type Mac = {
    readonly bin: string;
    readonly env: Readonly<Record<string, string>>;
    readonly home: string;
    readonly page: string;
};

function macOf(system: string, user: string, arch = 'arm64'): Mac {
    const [home, page, bin, temporary] = [folder(), folder(), folder(), folder()];
    const programs: Readonly<Record<string, string>> = {
        curl: 'for word in "$@"; do last="$word"; done\nwhile [ $# -gt 0 ]; do [ "$1" = --output ] && out="$2"; shift; done\n[ -f "$PAGE/$(basename "$last")" ] || exit 22\ncp "$PAGE/$(basename "$last")" "$out"',
        id: `echo ${user}`,
        uname: `case "$1" in -s) echo ${system} ;; -m) echo ${arch} ;; esac`,
    };
    for (const [name, body] of Object.entries(programs)) {
        lay(join(bin, name), `#!/bin/sh\n${body}\n`, 0o755);
    }
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    for (const name of others) {
        symlinkSync(join(home, '.other', 'bin', name), join(home, '.local', 'bin', name));
    }
    return {
        bin,
        env: { HOME: home, PAGE: page, PATH: `${bin}:/usr/bin:/bin`, TMPDIR: temporary },
        home,
        page,
    };
}

// value: the archive of a channel's release on the page: the app, whose command line answers its version and whose
// engine answers nothing, and the sums the page names, the archive's own or the one given.
function released(mac: Mac, channel: Channel, sum?: string, action = 'echo 1.2.3'): void {
    const archive = `${channels[channel].leaf}_darwin_arm64.tar.gz`;
    const tree = folder();
    mkdirSync(join(tree, 'Contents', 'Resources', 'bin'), { recursive: true });
    lay(join(tree, 'Contents', 'Resources', 'bin', 'spwn'), `#!/bin/sh\n${action}\n`, 0o755);
    lay(join(tree, 'Contents', 'Resources', 'bin', 'spwn-engine'), '#!/bin/sh\nexit 2\n', 0o755);
    const pack = fileURLToPath(new URL('../../../.github/release/pack.sh', import.meta.url));
    const packed = Bun.spawnSync(['/bin/sh', pack, tree, mac.page, channels[channel].leaf], {
        env: { ...mac.env },
    });
    expect(packed.exitCode).toBe(0);
    const own = createHash('sha256')
        .update(readFileSync(join(mac.page, archive)))
        .digest('hex');
    writeFileSync(
        join(mac.page, 'checksums.txt'),
        `${sum ?? own}  ${archive}\n${'0'.repeat(64)}  ${channels[channel].leaf}_darwin_amd64.tar.gz\n`,
    );
}

function interrupted(mac: Mac, refusal: object): () => void {
    const apps = join(mac.home, 'Applications');
    const app = `${channels.release.app}.app`;
    const sentinel = `.${app}.next`;
    const lock = `.${app}.install-lock`;
    const preserved = [sentinel];
    const contents: string[] = [];
    mkdirSync(join(apps, sentinel), { recursive: true });
    writeFileSync(join(apps, sentinel, 'keep'), 'theirs');
    if ('download' in refusal) {
        rmSync(join(mac.page, 'checksums.txt'));
    }
    if ('missing' in refusal) {
        writeFileSync(join(mac.page, 'checksums.txt'), '');
    }
    if ('unpack' in refusal) {
        lay(join(mac.bin, 'tar'), '#!/bin/sh\nexit 1\n', 0o755);
    }
    if ('empty' in refusal) {
        lay(join(mac.bin, 'tar'), '#!/bin/sh\nexit 0\n', 0o755);
    }
    if ('held' in refusal) {
        mkdirSync(join(apps, lock));
        preserved.push(lock);
    }
    if ('occupied' in refusal) {
        released(
            mac,
            'release',
            undefined,
            `mkdir "$HOME/Applications/${app}" && echo theirs > "$HOME/Applications/${app}/keep"`,
        );
        preserved.push(app);
        contents.push('keep');
    }
    if ('blocked' in refusal) {
        released(
            mac,
            'release',
            undefined,
            `printf theirs > "$HOME/.local/bin/${channels.release.leaf}"`,
        );
    }
    if ('broken' in refusal) {
        released(mac, 'release', undefined, 'exit 1');
    }
    if ('move' in refusal) {
        lay(join(mac.bin, 'mv'), '#!/bin/sh\nexit 1\n', 0o755);
    }
    return () => {
        expect(readFileSync(join(apps, sentinel, 'keep'), 'utf8')).toBe('theirs');
        expect(names(mac, join('Applications', app))).toStrictEqual(contents);
        expect(names(mac, 'Applications')).toStrictEqual(preserved.toSorted());
    };
}

function installed(
    mac: Mac,
    words: readonly string[],
): { readonly exit: number; readonly said: string } {
    const run = Bun.spawnSync(['/bin/sh', installer, ...words], { env: { ...mac.env } });
    return { exit: run.exitCode ?? -1, said: `${run.stdout.toString()}${run.stderr.toString()}` };
}

function names(mac: Mac, under: string): readonly string[] {
    try {
        return readdirSync(join(mac.home, under)).toSorted();
    } catch {
        return [];
    }
}

// value: each channel by the words that install it: the release by none, the channel next by its name.
const asked: readonly (readonly [Channel, readonly string[]])[] = [
    ['release', []],
    ['next', ['next']],
];

describe('install', () => {
    test.each(asked)(
        'testTheInstallerPutsTheAppAndOneLinkInTheHome: %s puts its app and one link to its command line',
        (channel, words) => {
            // Given - a Mac with another program's links, and the channel's release on the page
            const mac = macOf('Darwin', '501');
            released(mac, channel);

            // When - the installer runs for that channel
            const ran = installed(mac, words);

            // Then - its app is installed, its command links to the bundle's command line, the old links kept
            expect(ran).toMatchObject({ exit: 0 });
            const { app, leaf } = channels[channel];
            const apps = realpathSync(join(mac.home, 'Applications'));
            expect(readlinkSync(join(mac.home, '.local', 'bin', leaf))).toBe(
                join(apps, `${app}.app`, 'Contents', 'Resources', 'bin', 'spwn'),
            );
            expect(names(mac, 'Applications')).toStrictEqual([`${app}.app`]);
            expect(
                others.map((name) => readlinkSync(join(mac.home, '.local', 'bin', name))),
            ).toStrictEqual(others.map((name) => join(mac.home, '.other', 'bin', name)));
        },
    );

    test('both channels install side by side in one home, each under its own names', () => {
        // Given - a Mac whose page holds both channels' releases
        const mac = macOf('Darwin', '501');
        released(mac, 'release');
        const page = readFileSync(join(mac.page, 'checksums.txt'), 'utf8');
        released(mac, 'next');
        writeFileSync(
            join(mac.page, 'checksums.txt'),
            `${page}${readFileSync(join(mac.page, 'checksums.txt'), 'utf8')}`,
        );

        // When - the release is installed, then the channel next
        const ran = [installed(mac, []), installed(mac, ['next'])].map(({ exit }) => exit);

        // Then - both stand, each app and each command its own
        expect(ran).toStrictEqual([0, 0]);
        expect(names(mac, 'Applications')).toStrictEqual(
            [`${channels.next.app}.app`, `${channels.release.app}.app`].toSorted(),
        );
        expect(names(mac, '.local/bin')).toStrictEqual(
            [channels.next.leaf, channels.release.leaf, ...others].toSorted(),
        );
    });

    test.each([
        {
            says: 'is not what the release page names',
            sum: '1'.repeat(64),
            what: 'an archive of another sum',
        },
        { missing: true, says: 'names no sum', what: 'a missing checksum' },
        { unpack: true, says: 'could not be unpacked', what: 'a failed unpack' },
        { empty: true, says: 'holds no program', what: 'an empty archive' },
        { broken: true, says: 'does not answer', what: 'a broken CLI' },
        { move: true, says: 'could not be placed', what: 'a failed bundle move' },
        { download: true, says: 'did not give checksums.txt', what: 'a failed download' },
        { held: true, says: 'installation in progress', what: 'another installer' },
        { occupied: true, says: 'already there', what: 'an app arriving during staging' },
        { blocked: true, says: 'could not be made', what: 'a link arriving during staging' },
        { says: 'not yours to replace', taken: 'theirs', what: 'a file at the name of the link' },
        { says: 'runs on macOS alone', system: 'Linux', what: 'a system that is no Mac' },
        { arch: 'x86_64', says: 'no release is built for x86_64', what: 'an Intel Mac' },
        { says: 'never with sudo', user: '0', what: 'a run with sudo' },
        { says: 'is no channel', what: 'a word of no channel', words: ['beta'] },
    ] as const)('testTheInstallerRefusesAndLeavesNothing: $what', (refusal) => {
        // Given - a Mac, the release on its page, and what the case lays at the name of the link
        const mac = macOf(
            'system' in refusal ? refusal.system : 'Darwin',
            'user' in refusal ? refusal.user : '501',
            'arch' in refusal ? refusal.arch : 'arm64',
        );
        released(mac, 'release', 'sum' in refusal ? refusal.sum : undefined);
        const link = join(mac.home, '.local', 'bin', channels.release.leaf);
        const checkHome = interrupted(mac, refusal);
        const taken = 'taken' in refusal ? [refusal.taken] : [];
        for (const body of taken) {
            lay(link, body, 0o755);
        }

        // When - the installer runs
        const ran = installed(mac, 'words' in refusal ? refusal.words : []);

        // Then - it is refused, saying why, and leaves no app and no link of its own, theirs as it was
        expect(ran.exit).not.toBe(0);
        expect(ran.said).toContain(refusal.says);
        const guidance =
            'held' in refusal
                ? [
                      join(mac.home, 'Applications', '.Spwn.app.install-lock'),
                      'ls -la',
                      'only after confirming no installer is running',
                      'rmdir',
                  ]
                : [];
        expect(guidance.filter((words) => !ran.said.includes(words))).toStrictEqual([]);
        checkHome();
        if ('blocked' in refusal) {
            taken.push('theirs');
        }
        expect(names(mac, '.local/bin')).toStrictEqual(
            [...taken.map(() => channels.release.leaf), ...others].toSorted(),
        );
        expect(taken.map(() => readFileSync(link, 'utf8'))).toStrictEqual(taken);
    });

    test.each(['app', 'link'] as const)(
        'a name already taken is refused before anything is fetched: the %s',
        (place) => {
            // Given - a Mac with the release on its page, where another program holds one name, and a fetch leaves a mark
            const mac = macOf('Darwin', '501');
            released(mac, 'release');
            lay(join(mac.bin, 'curl'), '#!/bin/sh\ntouch "$HOME/fetched"\nexit 22\n', 0o755);
            const { app, leaf } = channels.release;
            const theirs = join(mac.home, '.other', 'gone');
            mkdirSync(join(mac.home, 'Applications'));
            const taken = {
                app: join(mac.home, 'Applications', `${app}.app`),
                link: join(mac.home, '.local', 'bin', leaf),
            }[place];
            symlinkSync(theirs, taken);

            // When - the installer runs
            const ran = installed(mac, []);

            // Then - it names what is there, fetched nothing, and leaves it alone and nothing beside it
            const told = ran.said.includes(`${basename(taken)} is already there`);
            expect({ exit: ran.exit, told }).toStrictEqual({ exit: 1, told: true });
            expect(names(mac, '')).not.toContain('fetched');
            expect(readlinkSync(taken)).toBe(theirs);
            expect(names(mac, 'Applications')).toStrictEqual(place === 'app' ? [`${app}.app`] : []);
            expect(names(mac, '.local/bin')).toStrictEqual(
                (place === 'link' ? [leaf, ...others] : others).toSorted(),
            );
        },
    );
});
