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

import { judge } from '../../../../core/machine/overview/internal/application/check.ts';
import { document } from '../../../../core/plugin/manifest.ts';

const plugins = join(import.meta.dirname, '../../../plugins');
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
    const run = (script: string) =>
        Bun.spawnSync(['sh', '-ec', script], {
            env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
        }).exitCode;
    return { bin, fake, home, run, sample };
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

// value: every check a job expects that asks the tools through the program the job installs, by the plugin giving it.
const asked = ['browser-shell', 'job-workspace', 'notebook-sample', 'video-sample'].flatMap(
    (name) => {
        const [manifest] = document.parse(
            'manifest',
            readFileSync(join(plugins, `${name}.yaml`), 'utf8'),
        );
        return manifest?.checks ?? [];
    },
);
const good: Readonly<Record<string, string>> = {
    'browser-ready': 'ok',
    'claude-auth': 'signed-in',
    'compiler-ready': 'ok',
    'docker-daemon': 'answers',
    'duckdb-answers': 'ok',
    'encoder-ready': 'ok',
    'fonts-ready': 'ok',
    'hyperframes-doctor': 'ok',
    'hyperframes-telemetry': 'off',
    'jupyter-kernel': 'python3',
    'ocr-ready': 'ok',
    'spreadsheet-ready': 'ok',
};
// value: the checks whose tool a job's own installer brings, which the system a spec runs on can never hold.
const installedByJobs = new Set([
    'browser-ready',
    'claude-auth',
    'duckdb-answers',
    'hyperframes-doctor',
    'hyperframes-telemetry',
    'jupyter-kernel',
]);
// value: a home with the check program of the jobs and a tool of each kind that answers as a working one does.
function checked() {
    const at = guest();
    const program = /cat > tools\/bin\/job-check <<'LAUNCH'\n(?<text>[\s\S]*?)\nLAUNCH\n/u.exec(
        installer('job-workspace'),
    )?.groups?.text;
    writeFileSync(join(at.bin, 'job-check'), program ?? '', { mode: 0o755 });
    for (const name of [
        'chromium',
        'ffmpeg',
        'ffprobe',
        'gcc',
        'jupyter-lab',
        'python',
        'soffice',
        'tesseract',
    ]) {
        at.fake(name, 'exit 0');
    }
    at.fake('claude', 'echo \'{"loggedIn": true}\'');
    at.fake('docker', 'echo 29.1.3');
    at.fake('duckdb', 'echo 42');
    at.fake('fc-list', 'printf .');
    at.fake('hyperframes', 'echo \'{"ok":true}\'');
    at.fake(
        'jq',
        'case "$*" in *config.json*) test -f "$HOME/.hyperframes/config.json" ;; *) grep -q true ;; esac',
    );
    mkdirSync(join(at.home, '.hyperframes'));
    writeFileSync(join(at.home, '.hyperframes/config.json'), '{"telemetryEnabled":false}');
    const row = (check: (typeof asked)[number]) => {
        const ran = Bun.spawnSync([join(at.bin, 'job-check'), check.name], {
            env: { HOME: at.home, PATH: `${at.bin}:/usr/bin:/bin` },
        });
        return judge(
            check,
            good[check.name] ?? '',
            [{ exit: ran.exitCode, output: ran.stdout.toString() }],
            new Date(0),
        );
    };
    return { ...at, row };
}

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

    test.each([
        ['developer', 'developer-sample/run.sh'],
        ['customer-support', 'support-sample/run.sh'],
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
    });

    test('every check of the jobs asks the program the jobs install and never the sample', () => {
        // Given - the checks of the four plugins that ask the tools of a job

        // Then - each asks by its own name and nothing it says comes from the sample
        expect(asked.map((check) => check.name).toSorted()).toStrictEqual(Object.keys(good));
        expect(asked.map((check) => check.read)).toStrictEqual(
            asked.map((check) => ['job-check', check.name]),
        );
        expect(installer('job-workspace')).not.toContain('work/sample');
    });

    test('each is as expected with no sample made, and still is once the sample is removed', () => {
        // Given - a fresh home whose tools work
        const { home, row, sample } = checked();
        rmSync(sample, { recursive: true });

        // When - the checks run before any sample, and after one was made and deleted
        const fresh = asked.map((check) => row(check).state);
        mkdirSync(join(home, 'work/sample'), { recursive: true });
        rmSync(join(home, 'work/sample'), { recursive: true });
        const after = asked.map((check) => row(check).state);

        // Then - every one is as expected both times
        expect(fresh).toStrictEqual(asked.map(() => 'as expected'));
        expect(after).toStrictEqual(fresh);
    });

    test.each([
        ['fails', 'exit 1'],
        ['is gone', undefined],
    ])('each shows its repair when its tool %s', (_case, does) => {
        // Given - every tool failing, or gone
        const at = checked();
        for (const name of readdirSync(at.bin).filter((one) => one !== 'job-check')) {
            if (does === undefined) {
                rmSync(join(at.bin, name));
            } else {
                at.fake(name, does);
            }
        }
        rmSync(join(at.home, '.hyperframes'), { recursive: true });

        // Then - no row is unknown and each carries the sentence that repairs it
        const own = asked.filter((check) => does !== undefined || installedByJobs.has(check.name));
        expect(
            own.map((check) => [check.name, at.row(check).state, at.row(check).fix]),
        ).toStrictEqual(own.map((check) => [check.name, 'needs a look', check.fix]));
    });
});
