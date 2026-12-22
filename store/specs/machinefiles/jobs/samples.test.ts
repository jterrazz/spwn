import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const plugins = join(import.meta.dirname, '../../../plugins');
const homes: string[] = [];

function guest() {
    const home = mkdtempSync(join(tmpdir(), 'job-sample-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    const sample = join(home, 'work/sample');
    mkdirSync(bin, { recursive: true });
    mkdirSync(sample, { recursive: true });
    const fake = (name: string, script: string) => {
        writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    };
    const run = (script: string) =>
        Bun.spawnSync(['sh', '-ec', script], {
            env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
        }).exitCode;
    return { bin, fake, home, run, sample };
}

function browserArchive(fake: (name: string, script: string) => void) {
    fake('uname', 'echo aarch64');
    fake('curl', 'exit 0');
    fake('sha256sum', 'cat >/dev/null');
    fake(
        'unzip',
        `while [ "$1" != -d ]; do shift; done
mkdir -p "$2/chrome-linux"
printf '#!/bin/sh\\nexit 0\\n' > "$2/chrome-linux/headless_shell"
chmod +x "$2/chrome-linux/headless_shell"`,
    );
}

function installer(name: string) {
    const plugin = Bun.YAML.parse(readFileSync(join(plugins, `${name}.yaml`), 'utf8'));
    let part: unknown = plugin;
    for (const key of ['app', 'install', 'script', '0', 'run']) {
        if (typeof part !== 'object' || part === null) {
            throw new TypeError(name);
        }
        part = Reflect.get(part, key);
    }
    if (typeof part !== 'string') {
        throw new TypeError(name);
    }
    return part;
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
        fake('ffmpeg', 'exit 0');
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
        fake('ffmpeg', 'exit 0');
        fake('ffprobe', 'echo 96');
        const receipt = join(sample, 'frames.txt');
        expect(run(script)).toBe(0);
        expect(existsSync(receipt)).toBe(true);
        fake(tool, 'exit 1');

        // Then - a rerun cannot show stale success
        expect(run(script)).not.toBe(0);
        expect(existsSync(receipt)).toBe(false);
        expect(existsSync(join(sample, 'preview.mp4'))).toBe(tool === 'ffmpeg');
    });

    test('the browser survives cache eviction, retries and a conflicting path', () => {
        // Given - a disposable home and local substitutes for the download and extraction
        const { bin, fake, home, run } = guest();
        const script = installer('browser-shell');
        browserArchive(fake);

        // Then - only its own link is reused
        expect(run(script)).toBe(0);
        rmSync(join(home, '.cache'), { force: true, recursive: true });
        expect(run('chromium --version')).toBe(0);
        expect(run(script)).toBe(0);
        const path = join(bin, 'chromium');
        rmSync(path);
        writeFileSync(path, 'owner');
        expect(run(script)).not.toBe(0);
        expect(readFileSync(path, 'utf8')).toBe('owner');
    });

    test('a corrupt browser download never reaches the extractor', () => {
        // Given - a corrupt archive
        const { fake, home, run } = guest();
        fake('curl', 'exit 0');
        fake('uname', 'echo aarch64');
        fake('sha256sum', 'exit 1');
        fake('unzip', 'touch "$HOME/unzipped"');

        // Then - integrity failure aborts before use
        const script = installer('browser-shell');
        expect(script).toContain('sha256sum');
        expect(run(script)).not.toBe(0);
        expect(existsSync(join(home, 'unzipped'))).toBe(false);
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

    test('the previous browser link can move without taking over a different link', () => {
        // Given - the exact old cache link, now dangling
        const { fake, run } = guest();
        const script = installer('browser-shell');
        browserArchive(fake);
        const old =
            '$HOME/.cache/ms-playwright/chromium_headless_shell-1208/chrome-linux/headless_shell';
        expect(run(`ln -s "${old}" "$HOME/.local/bin/chromium"`)).toBe(0);

        // Then - only that target may move
        expect([run(script), run('chromium --version')]).toStrictEqual([0, 0]);
        expect(run('ln -sfT /other "$HOME/.local/bin/chromium"')).toBe(0);
        expect(run(script)).not.toBe(0);
        expect(run('test "$(readlink "$HOME/.local/bin/chromium")" = /other')).toBe(0);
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
            `printf '%s\\n' '#!/bin/sh' 'test "$RTK_TELEMETRY_DISABLED" = 1' > "$4/rtk"
chmod +x "$4/rtk"`,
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
});
