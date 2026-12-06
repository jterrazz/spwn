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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { channels } from '../../../core/kernel/configuration/channels.ts';
import type { Channel } from '../../../core/kernel/configuration/channels.ts';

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

// value: a Mac in a folder of the proof: a home of its own with the old program's two links in `~/.local/bin`, the
// programs `uname`, `id` and `curl` it answers with, and a release page whose files lie in a folder, served by that
// `curl` alone; nothing is fetched, and nothing of the real home is reached.
type Mac = { readonly env: Readonly<Record<string, string>>; readonly home: string; readonly page: string };

function macOf(system: string, user: string): Mac {
    const [home, page, bin, temporary] = [folder(), folder(), folder(), folder()];
    const programs: Readonly<Record<string, string>> = {
        curl: 'for word in "$@"; do last="$word"; done\nwhile [ $# -gt 0 ]; do [ "$1" = --output ] && out="$2"; shift; done\n[ -f "$PAGE/$(basename "$last")" ] || exit 22\ncp "$PAGE/$(basename "$last")" "$out"',
        id: `echo ${user}`,
        uname: `case "$1" in -s) echo ${system} ;; -m) echo arm64 ;; esac`,
    };
    for (const [name, body] of Object.entries(programs)) {
        lay(join(bin, name), `#!/bin/sh\n${body}\n`, 0o755);
    }
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    for (const name of ['station', 'tart']) {
        symlinkSync(join(home, '.spwn', 'bin', name), join(home, '.local', 'bin', name));
    }
    return {
        env: { HOME: home, PAGE: page, PATH: `${bin}:/usr/bin:/bin`, TMPDIR: temporary },
        home,
        page,
    };
}

// value: the archive of a channel's release on the page: the app, whose command line answers its version and whose
// engine answers nothing, and the sums the page names, the archive's own or the one given.
function released(mac: Mac, channel: Channel, sum?: string): void {
    const archive = `${channels[channel].leaf}_darwin_arm64.tar.gz`;
    const tree = folder();
    mkdirSync(join(tree, 'Contents', 'Resources', 'bin'), { recursive: true });
    lay(join(tree, 'Contents', 'Resources', 'bin', 'spwn'), '#!/bin/sh\necho 1.2.3\n', 0o755);
    lay(join(tree, 'Contents', 'Resources', 'bin', 'spwn-engine'), '#!/bin/sh\nexit 2\n', 0o755);
    const packed = Bun.spawnSync(['tar', '-czf', join(mac.page, archive), '-C', tree, 'Contents']);
    expect(packed.exitCode).toBe(0);
    const own = createHash('sha256').update(readFileSync(join(mac.page, archive))).digest('hex');
    writeFileSync(
        join(mac.page, 'checksums.txt'),
        `${sum ?? own}  ${archive}\n${'0'.repeat(64)}  ${channels[channel].leaf}_darwin_amd64.tar.gz\n`,
    );
}

function installed(mac: Mac, words: readonly string[]): { readonly exit: number; readonly said: string } {
    const run = Bun.spawnSync(['/bin/sh', installer, ...words], { env: { ...mac.env } });
    return { exit: run.exitCode, said: `${run.stdout.toString()}${run.stderr.toString()}` };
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
            // Given - a Mac with the old program's links, and the channel's release on the page
            const mac = macOf('Darwin', '501');
            released(mac, channel);

            // When - the installer runs for that channel
            const ran = installed(mac, words);

            // Then - its app is in the folder of the apps, its command links to the bundle's command line, and the
            // old program's links are as they were
            expect(ran).toMatchObject({ exit: 0 });
            const { app, leaf } = channels[channel];
            const apps = realpathSync(join(mac.home, 'Applications'));
            expect(readlinkSync(join(mac.home, '.local', 'bin', leaf))).toBe(
                join(apps, `${app}.app`, 'Contents', 'Resources', 'bin', 'spwn'),
            );
            expect(names(mac, 'Applications')).toStrictEqual([`${app}.app`]);
            expect(
                ['station', 'tart'].map((name) => readlinkSync(join(mac.home, '.local', 'bin', name))),
            ).toStrictEqual(['station', 'tart'].map((name) => join(mac.home, '.spwn', 'bin', name)));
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
            [channels.next.leaf, channels.release.leaf, 'station', 'tart'].toSorted(),
        );
    });

    test.each([
        ['an archive of another sum', 'Darwin', '501', '1'.repeat(64), false, 'is not what the release page names'],
        ['a file at the name of the link', 'Darwin', '501', undefined, true, 'not yours to replace'],
        ['a system that is no Mac', 'Linux', '501', undefined, false, 'runs on macOS alone'],
        ['a run with sudo', 'Darwin', '0', undefined, false, 'never with sudo'],
        ['a word of no channel', 'Darwin', '501', undefined, false, 'is no channel'],
    ] as const)(
        'testTheInstallerRefusesAndLeavesNothing: %s',
        (_case, system, user, sum, taken, says) => {
            // Given - a Mac, the release on its page, and what the case lays
            const mac = macOf(system, user);
            released(mac, 'release', sum);
            const link = join(mac.home, '.local', 'bin', channels.release.leaf);
            if (taken) {
                lay(link, 'theirs', 0o755);
            }

            // When - the installer runs
            const ran = installed(mac, says === 'is no channel' ? ['beta'] : []);

            // Then - it is refused, saying why, and leaves no app and no link of its own
            expect(ran.exit).not.toBe(0);
            expect(ran.said).toContain(says);
            expect(names(mac, 'Applications')).toStrictEqual([]);
            expect(names(mac, '.local/bin')).toStrictEqual(
                taken ? [channels.release.leaf, 'station', 'tart'].toSorted() : ['station', 'tart'],
            );
            if (taken) {
                expect(readFileSync(link, 'utf8')).toBe('theirs');
            }
        },
    );
});
