import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nothingMounted } from './__setup__/guest.ts';

const plugins = join(import.meta.dirname, '../../../machines/plugins');
const homes: string[] = [];

function guest() {
    const home = mkdtempSync(join(tmpdir(), 'job-sample-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    const sample = join(home, 'work/sample');
    mkdirSync(bin, { recursive: true });
    mkdirSync(sample, { recursive: true });
    mkdirSync(join(home, '.local/share/job-sample/example'), { recursive: true });
    const fake = (name: string, script: string) => {
        writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    };
    const mounts = join(home, 'mountinfo');
    writeFileSync(mounts, nothingMounted);
    // value: an installer looks in the system's folders first, so the doubles stand in the first of them, and reads the
    // list of mounts of a guest.
    const run = (script: string) => {
        const doubled = script
            .replace('PATH="/usr/local/bin:', `PATH="${bin}:`)
            .replaceAll('/proc/self/mountinfo', () => mounts);
        return Bun.spawnSync(['sh', '-ec', doubled], {
            env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
        }).exitCode;
    };
    return { bin, fake, home, run, sample };
}

// value: an FFmpeg that writes the film it is asked for, and none when it only decodes one.
const film = 'for last; do :; done; test "$last" = - || echo film > "$last"';

function installer(name: string) {
    return readFileSync(join(plugins, name, 'scripts/install.sh'), 'utf8');
}

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { recursive: true, force: true });
    }
});

describe('samples', () => {
    test.each([95, 96, 960])('a render with %i frames', (frames) => {
        // Given - a local editor, decoder and a measured count
        const { fake, run, sample } = guest();
        const script = readFileSync(join(plugins, 'video-sample/render.sh'), 'utf8');
        fake('hyperframes', 'touch preview.mp4; echo \'{"ok":true,"enabled":false}\'');
        fake('jq', 'cat >/dev/null');
        fake('ffmpeg', film);
        fake('ffprobe', `echo ${String(frames)}`);
        const receipt = join(sample, 'frames.txt');

        // Then - only 96 decoded frames can leave a receipt and a failed rerun clears it
        expect(run(script) === 0).toBe(frames === 96);
        expect(existsSync(receipt)).toBe(frames === 96);
    });

    test.each(['ffmpeg', 'hyperframes'])('a failing %s invalidates the last result', (tool) => {
        // Given - a successful run followed by an editor or decoder failure
        const { fake, run, sample } = guest();
        const script = readFileSync(join(plugins, 'video-sample/render.sh'), 'utf8');
        fake('hyperframes', 'touch preview.mp4');
        fake('jq', 'exit 0');
        fake('ffmpeg', film);
        fake('ffprobe', 'echo 96');
        const receipt = join(sample, 'frames.txt');
        expect(run(script)).toBe(0);
        expect(existsSync(receipt)).toBe(true);
        fake(tool, 'exit 1');

        // Then - a rerun cannot show stale success
        expect(run(script)).not.toBe(0);
        expect(existsSync(receipt)).toBe(false);
        expect(existsSync(join(sample, 'preview.mp4'))).toBe(false);
    });

    test('job commands disable telemetry without replacing settings', () => {
        // Given - the launchers installed for both checks and user shells
        const script = installer('job-workspace');
        const developer = installer('developer-sample');

        // Then - Claude and RTK opt out before either program starts
        const flags = ['GH_TELEMETRY=0', 'DO_NOT_TRACK=1', 'OTEL_SDK_DISABLED=true'];
        expect(flags.filter((flag) => !developer.includes(flag))).toStrictEqual([]);
        expect(installer('video-sample')).toContain('HYPERFRAMES_NO_TELEMETRY=1');
        expect(script).not.toContain('settings.json');
        expect(script).toContain('rtk/releases/download/v');
    });

    test('both Claude and RTK inherit opt-outs on first use and retry with existing settings', () => {
        // Given - local commands that examine their own environment instead of calling a service
        const { fake, home, run } = guest();
        const script = installer('job-workspace');
        const settings = join(home, '.claude/settings.json');
        mkdirSync(join(home, '.claude'));
        writeFileSync(settings, '{"theme":"light"}');
        fake('uname', 'echo aarch64');
        fake(
            'curl',
            `while [ "$1" != -o ]; do shift; done
cat > "$2" <<'TOOL'
#!/bin/sh
set -eu
test "$DISABLE_TELEMETRY:$DISABLE_ERROR_REPORTING:$CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC" = 1:1:1
test "$CLAUDE_CODE_ENABLE_TELEMETRY:$OTEL_SDK_DISABLED" = 0:true
test "$*" = "auth status"
TOOL`,
        );
        fake('sha256sum', 'cat >/dev/null');
        fake(
            'tar',
            `while [ "$1" != -C ]; do shift; done
printf '%s\\n' '#!/bin/sh' 'test "$RTK_TELEMETRY_DISABLED" = 1' > "$2/rtk"
chmod +x "$2/rtk"`,
        );

        // Then - installation and reinstallation preserve the settings and guard both commands
        const attempt = () => [
            run(script),
            run('claude auth status'),
            run('rtk --version'),
            readFileSync(settings, 'utf8'),
        ];
        const expected = [0, 0, 0, '{"theme":"light"}'];
        expect([attempt(), attempt()]).toStrictEqual([expected, expected]);
    });

    test('the sample reconciles both sides and reports the difference in cents', () => {
        // Given - the shipped script and a successful receipt scan
        const { fake, run, sample } = guest();
        const script = readFileSync(join(plugins, 'bookkeeper-sample/run.sh'), 'utf8');
        fake('soffice', 'exit 0');
        fake('pdftotext', 'exit 0');
        fake('pdftoppm', 'exit 0');
        fake('tesseract', 'echo 1200 > scanned.txt');

        // Then - every item is matched, missing or different
        expect(run(script)).toBe(0);
        const result = readFileSync(join(sample, 'reconciliation.txt'), 'utf8');
        expect(result.trim().split('\n')).toStrictEqual([
            '101 matched 1200',
            '102 difference 50',
            '103 missing receipt 2000',
            '104 missing statement entry 500',
        ]);
    });

    test('two builds leave a checked report and a failed comparison clears it', () => {
        // Given - a local compiler and a reader that lists the two public interfaces
        const { fake, run, sample } = guest();
        const script = readFileSync(join(plugins, 'reverse-engineer-sample/run.sh'), 'utf8');
        fake('clang', 'for last; do :; done; printf "library" > "$last"');
        fake(
            'rea',
            'test "$1" = inspect-artifact && test "$3" = --json || exit 1\necho \'{"subject":{"identity":{"format":"elf","architecture":"arm64"}}}\'',
        );
        fake(
            'llvm-nm',
            [
                'for last; do :; done',
                'echo palette_version',
                'case "$last" in *before.so) echo palette_rgb ;; *after.so) echo palette_rgba ;; esac',
            ].join('\n'),
        );
        const report = join(sample, 'report.md');
        const changes = join(sample, 'changes.json');

        // Then - the report and the machine-readable result agree, and a bad rerun leaves neither
        expect(run(script)).toBe(0);
        expect(readFileSync(report, 'utf8')).toContain('Removed `palette_rgb`');
        expect(JSON.parse(readFileSync(changes, 'utf8'))).toStrictEqual({
            added: ['palette_rgba'],
            removed: ['palette_rgb'],
            retained: ['palette_version'],
        });
        fake('llvm-nm', 'echo palette_version');
        expect(run(script)).not.toBe(0);
        expect([existsSync(report), existsSync(changes)]).toStrictEqual([false, false]);
    });

    test('a failed REA inspection leaves no success report', () => {
        // Given - the compiler works but the first artifact cannot be identified
        const { fake, run, sample } = guest();
        const script = readFileSync(join(plugins, 'reverse-engineer-sample/run.sh'), 'utf8');
        fake('clang', 'for last; do :; done; printf "library" > "$last"');
        fake('rea', `touch "${sample}/inspected"; echo "{}"`);
        const report = join(sample, 'report.md');
        writeFileSync(report, 'previous run');

        // Then - symbol comparison never starts and the obsolete report is gone
        fake('llvm-nm', `touch "${sample}/comparison"`);
        expect(run(script)).not.toBe(0);
        expect(existsSync(report)).toBe(false);
        expect(existsSync(join(sample, 'inspected'))).toBe(true);
        expect(existsSync(join(sample, 'comparison'))).toBe(false);
    });

    test.each([
        ['developer', 'developer-sample/run.sh'],
        ['reverse-engineer', 'reverse-engineer-sample/run.sh'],
        ['data-analyst', 'notebook-sample/notebook.sh'],
        ['bookkeeper', 'bookkeeper-sample/run.sh'],
        ['video-editor', 'video-sample/render.sh'],
    ])('the %s sample makes its own folder and is placed outside it', (_job, path) => {
        // Given - the plugin and its script
        const [plugin = ''] = path.split('/');
        const manifest = readFileSync(join(plugins, `${plugin}.yaml`), 'utf8');
        const script = readFileSync(join(plugins, path), 'utf8');

        // Then - nothing Spwn places is in the folder a person deletes, and the script makes that folder again
        expect(manifest).not.toContain('work/sample');
        expect(script).toContain('mkdir -p "$HOME/work/sample"');
        expect(manifest).toContain('to: ~/work/start.md');
    });

    test.each([
        ['developer', 'developer-sample/run.sh', 'git'],
        ['reverse-engineer', 'reverse-engineer-sample/run.sh', 'clang'],
        ['data-analyst', 'notebook-sample/notebook.sh', 'duckdb'],
        ['bookkeeper', 'bookkeeper-sample/run.sh', 'soffice'],
        ['video-editor', 'video-sample/render.sh', 'ffmpeg'],
    ])('the %s sample gives its tools a home of their own', (_job, path, first) => {
        // Given - the first tool noting the home it is given, then stopping the sample
        const { fake, home, run } = guest();
        const notes = join(home, 'notes');
        fake(first, `echo "$HOME" >> ${notes}; exit 1`);
        fake('jupyter-lab', 'exit 0');

        // Then - it is not shown the home of the person, and its own is gone at the end
        const script = readFileSync(join(plugins, path), 'utf8');
        expect(run(script)).not.toBe(0);
        const given = readFileSync(notes, 'utf8').trim().split('\n');
        expect(given.filter((one) => one.startsWith(home) || existsSync(one))).toStrictEqual([]);
    });

    test('every job opens on one page, with the same first steps and its own next ones', () => {
        // Given - the first page of each job
        const pages = ['developer', 'reverse-engineer', 'notebook', 'bookkeeper', 'video'].map(
            (name) => readFileSync(join(plugins, `${name}-sample/start.md`), 'utf8').split('\n## '),
        );

        // Then - the first task comes before sign-in, with a choice of where the agent works
        expect(new Set(pages.map(([first = '']) => first.trim())).size).toBe(1);
        expect(pages[0]?.[0]).toContain('needs no account');
        expect(pages[0]?.[0]).toMatch(/job-sample.*claude auth login/su);
        expect(pages[0]?.[0]).toContain('agent on your Mac');
        expect(new Set(pages.map(([, own]) => own)).size).toBe(5);
    });
});
