import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const scripts = join(import.meta.dir, '../../../machines/plugins/browser-sandbox/scripts');
const made: string[] = [];

// value: the programs of the system the scripts ask, each noting its words; the parser of AppArmor loads and unloads a
// profile as the kernel's list then says it, and refuses while a file `refuses` is there. A hardened Ubuntu may refuse
// `install` to an account, as the runner of GitHub does, so no script may ask it.
const doubles: Readonly<Record<string, string>> = {
    apparmor_parser: `test ! -e "$at/refuses"
if [ "$1" = -r ]; then echo 'spwn-browser-shell (unconfined)' > "$at/loaded"; else : > "$at/loaded"; fi`,
    chown: ':',
    curl: 'while [ "$1" != -o ]; do shift; done; echo zip > "$2"',
    install: 'echo "install: Permission denied" >&2; exit 126',
    sha256sum: 'cat > /dev/null; test ! -e "$at/other"',
    uname: 'echo aarch64',
    unzip: `while [ "$1" != -d ]; do shift; done
mkdir -p "$2/chrome-linux"
printf '#!/bin/sh\\n' > "$2/chrome-linux/headless_shell"
chmod 777 "$2/chrome-linux/headless_shell"`,
};

// value: a machine as the scripts see it, its folders in one of the proof's own, with the limit of Ubuntu as it is said.
function machine(limit: string | undefined) {
    const at = mkdtempSync(join(tmpdir(), 'browser-sandbox-'));
    made.push(at);
    for (const folder of ['bin', 'apparmor.d']) {
        mkdirSync(join(at, folder));
    }
    for (const [name, text] of Object.entries(doubles)) {
        const note = `at=${at}; echo "${name} $1" >> "$at/notes"`;
        writeFileSync(join(at, 'bin', name), `#!/bin/sh\nset -eu\n${note}\n${text}\n`, {
            mode: 0o755,
        });
    }
    if (limit !== undefined) {
        writeFileSync(join(at, 'limit'), `${limit}\n`);
    }
    // value: 0 once a script passes, or the code it ends with and what it said, so a failure shows its cause.
    const run = (script: string, change: (text: string) => string = (text) => text) => {
        const text = readFileSync(join(scripts, script), 'utf8');
        const here = change(text)
            .replace('PATH=', `PATH=${at}/bin:`)
            .replaceAll('/opt/spwn', `${at}/opt/spwn`)
            .replaceAll('/etc/apparmor.d', `${at}/apparmor.d`)
            .replace(/^limit=.*$/mu, `limit=${at}/limit`)
            .replace(/^loaded=.*$/mu, `loaded=${at}/loaded`)
            .replace(/^enabled=.*$/mu, `enabled=${at}/enabled`);
        const { exitCode, stderr } = Bun.spawnSync(['sh', '-c', here]);
        return exitCode === 0 ? 0 : `${exitCode}: ${stderr.toString().trim()}`;
    };
    const there = () => (existsSync(join(at, 'opt/spwn')) ? readdirSync(join(at, 'opt/spwn')) : []);
    const parsed = () =>
        readFileSync(join(at, 'notes'), 'utf8')
            .split('\n')
            .filter((line) => line.startsWith('apparmor_parser'));
    const profile = join(at, 'apparmor.d/spwn-browser-shell');
    return { at, parsed, profile, run, there };
}

const root =
    /^root=\/opt\/spwn\/(?<name>\S+)$/mu.exec(readFileSync(join(scripts, 'install.sh'), 'utf8'))
        ?.groups?.name ?? '';

describe('laid', () => {
    afterEach(() => {
        for (const at of made.splice(0)) {
            rmSync(at, { force: true, recursive: true });
        }
    });

    test('the right goes to the very program that was laid, and nobody else may write it', () => {
        // Given - a machine with the limit
        const { at, parsed, profile, run, there } = machine('1');

        // Then - one folder, one profile of one exact path, loaded, and the mark
        expect(run('install.sh')).toBe(0);
        expect(there()).toStrictEqual([root]);
        const program = join(at, 'opt/spwn', root, 'chrome-linux/headless_shell');
        expect(readFileSync(profile, 'utf8').match(/^profile .*$/gmu)).toStrictEqual([
            `profile spwn-browser-shell ${program} flags=(unconfined) {`,
        ]);
        expect(
            Bun.spawnSync([
                'find',
                join(at, 'opt'),
                '-perm',
                '-020',
                '-o',
                '-perm',
                '-002',
            ]).stdout.toString(),
        ).toBe('');
        expect([existsSync(join(at, 'opt/spwn', root, '.whole')), parsed()]).toStrictEqual([
            true,
            ['apparmor_parser -r'],
        ]);
    });

    test.each([undefined, '0'])('a machine whose limit is %s gets no profile', (limit) => {
        // Given - a system that limits nothing, whose parser may not read such a profile
        const { parsed, profile, run, there } = machine(limit);

        // Then - the browser is there, and AppArmor was neither asked nor written to
        expect(run('install.sh')).toBe(0);
        expect([there(), existsSync(profile), parsed()]).toStrictEqual([[root], false, []]);
    });

    test('a profile AppArmor refuses is not kept, and the install is not done', () => {
        // Given - a parser that refuses
        const { at, profile, run } = machine('1');
        writeFileSync(join(at, 'refuses'), '');

        // Then - it fails with no profile and no mark, and passes once the parser does
        const refused = run('install.sh');
        expect([
            refused === 0,
            existsSync(profile),
            existsSync(join(at, 'opt/spwn', root, '.whole')),
        ]).toStrictEqual([false, false, false]);
        rmSync(join(at, 'refuses'));
        expect(run('install.sh')).toBe(0);
    });

    test('another archive than the one expected leaves nothing', () => {
        // Given - a sum that does not match
        const { at, profile, run, there } = machine('1');
        writeFileSync(join(at, 'other'), '');

        // Then - no browser and no right
        expect(run('install.sh')).not.toBe(0);
        expect([there(), existsSync(profile)]).toStrictEqual([[], false]);
    });

    test('a new pin replaces the browser and the profile of the last one', () => {
        // Given - the pin before
        const { profile, run, there } = machine('1');
        const before = root.replace(/-[\da-f]{8}$/u, '-00000000');
        expect(run('install.sh', (text) => text.replace(root, before))).toBe(0);
        expect(readFileSync(profile, 'utf8')).toContain(before);

        // Then - one browser is left, the one the profile names
        expect(run('install.sh')).toBe(0);
        expect(there()).toStrictEqual([root]);
        const now = readFileSync(profile, 'utf8');
        expect([now.includes(`/${root}/`), now.includes(before)]).toStrictEqual([true, false]);
    });

    test('a removal unloads the profile, then leaves nothing, and may run again', () => {
        // Given - the browser with its right
        const { at, parsed, profile, run } = machine('1');
        expect(run('install.sh')).toBe(0);

        // Then - the right is out of the kernel and every file is gone
        expect([run('remove.sh'), run('remove.sh')]).toStrictEqual([0, 0]);
        expect(parsed()).toStrictEqual(['apparmor_parser -r', 'apparmor_parser -R']);
        expect(readFileSync(join(at, 'loaded'), 'utf8')).toBe('');
        expect([existsSync(profile), existsSync(join(at, 'opt/spwn'))]).toStrictEqual([
            false,
            false,
        ]);
    });

    test('a removal that cannot unload the profile keeps the file that names it', () => {
        // Given - a parser that refuses once the profile is loaded
        const { at, profile, run, there } = machine('1');
        expect(run('install.sh')).toBe(0);
        writeFileSync(join(at, 'refuses'), '');

        // Then - it fails, and nothing is taken
        expect(run('remove.sh')).not.toBe(0);
        expect([existsSync(profile), there()]).toStrictEqual([true, [root]]);
    });

    test('a right loaded by an install that was cut before its file goes too', () => {
        // Given - the profile in the kernel, and no file that names it
        const { at, profile, run } = machine('1');
        expect(run('install.sh')).toBe(0);
        rmSync(profile);

        // Then - the kernel holds it no more
        expect(run('remove.sh')).toBe(0);
        expect(readFileSync(join(at, 'loaded'), 'utf8')).toBe('');
    });

    test('a removal that cannot read what the kernel holds says so and takes nothing', () => {
        // Given - the profile on disk, and a list nobody can read under an AppArmor that runs
        const { at, profile, run, there } = machine('1');
        expect(run('install.sh')).toBe(0);
        rmSync(join(at, 'loaded'));
        writeFileSync(join(at, 'enabled'), 'Y\n');

        // Then - it fails with everything in place, and passes where AppArmor is off
        const says = `1: browser-sandbox: ${at}/loaded cannot be read, so nothing says whether the profile is still loaded, and nothing was removed`;
        expect([run('remove.sh'), existsSync(profile), there()]).toStrictEqual([
            says,
            true,
            [root],
        ]);
        writeFileSync(join(at, 'enabled'), 'N\n');
        expect([run('remove.sh'), existsSync(profile), there()]).toStrictEqual([0, false, []]);
    });

    test('a removal on a machine with no limit asks AppArmor nothing', () => {
        // Given - the browser alone
        const { parsed, run, there } = machine(undefined);
        expect(run('install.sh')).toBe(0);

        // Then - it goes
        expect([run('remove.sh'), there(), parsed()]).toStrictEqual([0, [], []]);
    });
});
