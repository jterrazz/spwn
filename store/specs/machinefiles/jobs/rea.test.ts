import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, guest, scriptOf } from './__setup__/guest.ts';

afterEach(cleared);

// value: give the installed check only a small, predictable system. Each check uses its own files.
function setup() {
    const { bin, home, run } = guest();
    expect(run(scriptOf('job-rea'))).toBe(0);
    // invariant: an optional reader installed on the test host must never mask one missing from the guest.
    for (const name of ['cmp', 'env', 'grep', 'mktemp', 'rm']) {
        const system = existsSync(`/usr/bin/${name}`) ? '/usr/bin' : '/bin';
        symlinkSync(join(system, name), join(bin, name));
    }
    const script = readFileSync(join(bin, 'rea-check'), 'utf8').replace(
        'export PATH=/usr/local/bin:/usr/bin:/bin',
        `export PATH="${bin}"`,
    );
    const put = (name: string, program: string) => {
        writeFileSync(join(bin, name), `#!/bin/sh\n${program}\n`, { mode: 0o700 });
    };
    const probe = (...names: readonly string[]) =>
        Bun.spawnSync(['sh', '-c', script, 'rea-check', ...names], {
            env: { HOME: home, PATH: '/usr/bin:/bin', PYTHONPATH: home, NODE_OPTIONS: '--bad' },
        });
    const check = (name: string) => probe(name).stdout.toString().trim();
    put('timeout', 'shift 3; exec "$@"');
    put('rea', 'test -z "$NODE_OPTIONS" && test -n "$JOB_ROOM" && echo 7.2.0');
    return { bin, check, home, probe, put };
}

describe('rea', () => {
    test('keeps the previous reader when compilation fails', () => {
        // Given - a complete installation and an updated build that the compiler rejects
        const at = guest();
        const script = scriptOf('job-ghidra');
        expect(at.run(script)).toBe(0);
        const entry = join(at.bin, 'ghidra-headless');
        const installed = readFileSync(entry, 'utf8');
        const next = script.replace(/^root=.+$/mu, 'root=job-ghidra-12.3-12345678');
        writeFileSync(join(at.home, 'doubles/make'), '#!/bin/sh\necho failed >&2\nexit 2\n', {
            mode: 0o755,
        });

        // When - the compiler fails during the update
        const update = at.execute(next);

        // Then - the old reader still works and the new destination remains empty
        expect(update.exitCode).not.toBe(0);
        expect(update.stderr.toString()).toContain('Ghidra could not be built');
        expect(existsSync(join(at.share, 'job-ghidra-12.3-12345678'))).toBe(false);
        expect(readFileSync(entry, 'utf8')).toBe(installed);
    });

    test('makes the official source and manual available offline', () => {
        // Given - the release installed in a new guest
        const { bin, check } = setup();
        const command = join(bin, 'rea-source');
        expect(existsSync(command)).toBe(true);
        const source = Bun.spawnSync([command], { env: { PATH: '/usr/bin:/bin' } });
        const folder = source.stdout.toString().trim();

        // When - the offline manual goes missing
        expect(source.exitCode).toBe(0);
        expect(existsSync(join(folder, 'package.json'))).toBe(true);
        const manual = join(folder, 'docs/README.md');
        expect(existsSync(manual)).toBe(true);
        rmSync(manual);

        // Then - the job no longer advertises a complete installation
        expect(check('rea-ready')).toContain('rea-ready: broken (REA source or manual)');
    });

    test('verifies the skill copy and its references in the agent’s folder', () => {
        // Given - the release reference is present and the guest has no skill yet
        const { bin, check, home } = setup();
        const source = Bun.spawnSync([join(bin, 'rea-source')])
            .stdout.toString()
            .trim();
        const name = 'reverse-engineer-anything';
        const expected = join(source, '.agents/skills', name);
        const installed = join(home, '.claude/skills', name);
        const reference = 'references/desktop-build.md';
        const write = (location: string) => {
            mkdirSync(join(location, 'references'), { recursive: true });
            writeFileSync(join(location, 'SKILL.md'), 'Use the local tool.');
            writeFileSync(join(location, reference), 'Check the file type.');
        };
        write(expected);
        expect(check('rea-skill-ready')).toContain('broken');

        // When - the skill is installed and later someone changes a reference
        write(installed);
        expect(check('rea-skill-ready')).toBe('rea-skill-ready: ok');
        writeFileSync(join(installed, reference), 'edited');

        // Then - it reports the drift and leaves the person's edit alone
        expect(check('rea-skill-ready')).toContain('broken (REA skill reference)');
        expect(readFileSync(join(installed, reference), 'utf8')).toBe('edited');
    });

    test('gives an agent a failing exit status even if the last check passes', () => {
        // Given - the release is installed but the skill is still absent
        const { probe } = setup();
        expect(probe('rea-ready').exitCode).toBe(0);

        // When - an agent asks for both checks before starting work
        const answer = probe('rea-skill-ready', 'rea-ready');

        // Then - it can stop on failure and still report every result
        expect(answer.exitCode).toBe(1);
        expect(answer.stdout.toString().trim().split('\n')).toStrictEqual([
            'rea-skill-ready: broken (REA skill)',
            'rea-ready: ok',
        ]);
        expect(probe('unknown').exitCode).toBe(2);
    });

    test('checks the release independent of user settings', () => {
        // Given - the official version followed by an older one
        const { check, put } = setup();

        // Then - only the expected release is ready
        expect(check('rea-ready')).toBe('rea-ready: ok');
        put('rea', 'echo 7.1.0');
        expect(check('rea-ready')).toContain('rea-ready: broken');
    });

    test('checks the public names of a locally built library', () => {
        // Given - a compiler, a reader and an artifact identified by REA
        const { check, put } = setup();
        for (const name of 'abidiff clang cmake file gdb llvm-nm llvm-objdump llvm-readobj ninja nm objdump pahole pkg-config readelf strings'.split(
            ' ',
        )) {
            put(name, ':');
        }
        put('clang', 'for last; do :; done; printf "library" > "$last"');
        put(
            'rea',
            'test "$1" = inspect-artifact && echo \'{"subject":{"identity":{"format":"elf","architecture":"arm64"}}}\'',
        );
        put('jq', 'grep -q arm64 "$3"');
        put('llvm-nm', 'echo palette_version');

        // Then - a reader that returns no names is broken, even when it exits successfully
        expect(check('analysis-ready')).toBe('analysis-ready: ok');
        put('llvm-nm', ':');
        expect(check('analysis-ready')).toContain('analysis-ready: broken');
        put('rea', 'exit 124');
        expect(check('analysis-ready')).toContain('REA timed out');
    });

    test('runs the integration checks through REA and names the provider that failed', () => {
        // Given - the probes for a local module, Android resources and the native reader
        const { check, put } = setup();
        put('ghidra-headless', ':');
        put('wat2wasm', 'test -s "$1" && echo module > "$3"');
        put('jq', 'grep -q good "$3"');
        const ok = `case "$1" in
    inspect-wasm-artifact) test -s "$2" && echo good ;;
    inspect-apktool-client) echo good ;;
    doctor) test "$2" = --provider && case "$3" in
        jadx) echo good ;;
        ghidra) echo good ;;
        kuna) echo good ;;
    esac ;;
    *) exit 2 ;;
esac`;
        put('rea', ok);

        // Then - a successful exit alone is insufficient
        expect(check('providers-ready')).toBe('providers-ready: ok');
        put('rea', ok.replace('&& echo good', '&& echo bad'));
        expect(check('providers-ready')).toContain('broken (WABT');
        put('rea', ok.replace('client) echo good', 'client) echo bad'));
        expect(check('providers-ready')).toContain('broken (Apktool');
        const diagnoses = ['jadx', 'ghidra', 'kuna'].map((provider) => {
            put('rea', ok.replace(`${provider}) echo good`, `${provider}) echo bad`));
            return check('providers-ready');
        });
        expect(diagnoses).toStrictEqual([
            'providers-ready: broken (JADX and JDK)',
            'providers-ready: broken (Ghidra and JDK)',
            'providers-ready: broken (Kuna)',
        ]);
    });

    test('names a slow integration separately from an unsupported version', () => {
        // Given - the machine is under load
        const { check, put } = setup();
        put('ghidra-headless', ':');
        put('wat2wasm', ':');
        put('rea', 'exit 124');

        // Then - the next step is to retry the check
        expect(check('providers-ready')).toContain('timed out');
    });

    test('reports an absent reader and a broken SQLite before a job starts', () => {
        // Given - local format readers and an isolated Python
        const { bin, check, put } = setup();
        for (const name of 'aapt bsdtar capinfos exiftool jar java javac javap plistutil prlimit protoc ps python3 sigrok-cli sqlite3 tshark unzip wasm-objdump wasm-validate wasm2wat wat2wasm xmllint xxd yara zip zstd'.split(
            ' ',
        )) {
            put(name, ':');
        }
        put('python3', 'test -z "$PYTHONPATH"');
        put('javap', 'echo "public static int shade();"');
        put('wasm2wat', 'echo "(module)"');
        put('sqlite3', 'echo 42');

        // Then - the check distinguishes an absent program from one that cannot read its own data
        expect(check('formats-ready')).toBe('formats-ready: ok');
        put('sqlite3', 'echo 0');
        expect(check('formats-ready')).toContain('formats-ready: broken');
        put('sqlite3', 'echo 42');
        rmSync(join(bin, 'sigrok-cli'));
        expect(check('formats-ready')).toContain('missing sigrok-cli');
        put('sigrok-cli', ':');
        rmSync(join(bin, 'wasm2wat'));
        expect(check('formats-ready')).toContain('missing wasm2wat');
    });
});
