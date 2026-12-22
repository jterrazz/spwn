import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { judge } from '../../../core/machine/overview/internal/application/check.ts';
import { document } from '../../../core/plugin/manifest.ts';

const plugins = join(import.meta.dir, '../../../store/plugins');
const homes: string[] = [];

// value: the program the jobs ask their tools through, as the installer of the job writes it.
const program =
    /cat > tools\/bin\/job-check <<'LAUNCH'\n(?<text>[\s\S]*?)\n *LAUNCH\n/u
        .exec(readFileSync(join(plugins, 'job-workspace.yaml'), 'utf8'))
        ?.groups?.text?.replaceAll(/^ {18}/gmu, '') ?? '';

function guest() {
    const home = mkdtempSync(join(tmpdir(), 'job-check-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    mkdirSync(bin, { recursive: true });
    const fake = (name: string, script: string) => {
        writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    };
    return { bin, fake, home };
}

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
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
    writeFileSync(join(at.bin, 'job-check'), program, { mode: 0o755 });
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

describe('job checks', () => {
    test('every check of the jobs asks the program the jobs install and never the sample', () => {
        // Given - the checks of the four plugins that ask the tools of a job

        // Then - each asks by its own name and nothing it says comes from the sample
        expect(asked.map((check) => check.name).toSorted()).toStrictEqual(Object.keys(good));
        expect(asked.map((check) => check.read)).toStrictEqual(
            asked.map((check) => ['job-check', check.name]),
        );
        expect(program).toStartWith('#!/bin/sh\n');
        expect(program).not.toContain('work/sample');
    });

    test('each is as expected with no sample made, and still is once the sample is removed', () => {
        // Given - a fresh home whose tools work
        const { home, row } = checked();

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
