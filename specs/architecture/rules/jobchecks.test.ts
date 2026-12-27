import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { judge } from '../../../packages/core/machine/overview/internal/application/check.ts';
import { document } from '../../../packages/core/plugin/manifest.ts';

const plugins = join(import.meta.dir, '../../../store/machines/plugins');
const homes: string[] = [];

// value: the program the jobs ask their tools through, as the installer of the job writes it.
const program =
    /cat > tools\/bin\/job-check <<'LAUNCH'\n(?<text>[\s\S]*?)\nLAUNCH\n/u.exec(
        readFileSync(join(plugins, 'job-workspace/scripts/install.sh'), 'utf8'),
    )?.groups?.text ?? '';

// value: where the program looks for the tools of the system.
const system = 'export PATH=/usr/local/bin:/usr/bin:/bin\n';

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
// value: a tool of each kind that does the task it is given, as a working one does.
const tools: Readonly<Record<string, string>> = {
    chromium: "echo '<html><head></head><body>42</body></html>'",
    claude: 'echo \'{"loggedIn": true}\'',
    docker: 'echo 29.1.3',
    duckdb: 'echo 42',
    'fc-list': 'printf .',
    ffmpeg: 'for last; do :; done; echo film > "$last"',
    ffprobe: 'echo 5',
    gcc: String.raw`for last; do :; done; printf '#!/bin/sh\necho 42\n' > "$last"; chmod +x "$last"`,
    hyperframes: 'echo \'{"ok":true}\'',
    jq: 'for last; do :; done; grep -qE \'"ok":true|"telemetryEnabled":false\' "$last"',
    'jupyter-lab': ':',
    python: ':',
    soffice: 'echo page > a.pdf',
    // value: a reader takes a mark that touches the edge of the picture for a part of the number.
    tesseract: 'test -s "$1" && ! tail -n +3 "$1" | grep -q "^1" && echo 42',
};
// value: the tool each check asks.
const askedTool: Readonly<Record<string, string>> = {
    'browser-ready': 'chromium',
    'claude-auth': 'claude',
    'compiler-ready': 'gcc',
    'docker-daemon': 'docker',
    'duckdb-answers': 'duckdb',
    'encoder-ready': 'ffmpeg',
    'fonts-ready': 'fc-list',
    'hyperframes-doctor': 'hyperframes',
    'hyperframes-telemetry': 'jq',
    'jupyter-kernel': 'python',
    'ocr-ready': 'tesseract',
    'spreadsheet-ready': 'soffice',
};

// value: the `timeout` every Linux guest ships, as the checks call it, for a Mac that has none: the task after its three
// words, ended by an alarm at the same bound.
const bounded = `#!/bin/sh\nbound=$3\nshift 3\nexec /usr/bin/perl -e 'alarm shift; exec @ARGV' "$bound" "$@"\n`;

// value: a home with the check program of the jobs and every tool working, each noting the folder it was started in,
// the home it was given and what it was told to load first.
function checked() {
    const home = mkdtempSync(join(tmpdir(), 'job-check-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    const notes = join(home, 'notes');
    mkdirSync(bin, { recursive: true });
    const fake = (name: string, script: string) => {
        const note = `echo "${name} $(pwd) $HOME \${NODE_OPTIONS-}\${BASH_ENV-}\${PYTHONSTARTUP-}" >> ${notes}`;
        writeFileSync(join(bin, name), `#!/bin/sh\n${note}\n${script}\n`, { mode: 0o755 });
    };
    for (const [name, script] of Object.entries(tools)) {
        fake(name, script);
    }
    if (Bun.which('timeout', { PATH: '/usr/bin:/bin' }) === null) {
        writeFileSync(join(bin, 'timeout'), bounded, { mode: 0o755 });
    }
    writeFileSync(
        join(bin, 'job-check'),
        program.replace(system, `export PATH=${bin}:/usr/bin:/bin\n`),
        {
            mode: 0o755,
        },
    );
    mkdirSync(join(home, '.hyperframes'));
    writeFileSync(join(home, '.hyperframes/config.json'), '{"telemetryEnabled":false}');
    const row = (check: (typeof asked)[number]) => {
        const ran = Bun.spawnSync([join(bin, 'job-check'), check.name], {
            cwd: home,
            env: {
                BASH_ENV: join(home, 'hostile.sh'),
                HOME: home,
                NODE_OPTIONS: `--require=${join(home, 'hostile.js')}`,
                PATH: `${bin}:/usr/bin:/bin`,
                PYTHONSTARTUP: join(home, 'hostile.py'),
            },
        });
        return judge(
            check,
            good[check.name] ?? '',
            [{ exit: ran.exitCode ?? -1, output: ran.stdout.toString() }],
            new Date(0),
        );
    };
    const states = () => asked.map((check) => [check.name, row(check).state]);
    return { bin, fake, home, notes, row, states };
}

// value: a path as Linux writes it: the `/tmp` of a Mac is a link to `/private/tmp`.
const plain = (text: string): string => text.replaceAll('/private/tmp/', '/tmp/');

const allGood = asked.map((check) => [check.name, 'as expected']);

describe('job checks', () => {
    test('every check of the jobs asks the program the jobs install and never the sample', () => {
        // Given - the checks of the four plugins that ask the tools of a job

        // Then - each asks by its own name and nothing it says comes from the sample
        expect(asked.map((check) => check.name).toSorted()).toStrictEqual(Object.keys(good));
        expect(asked.map((check) => check.read)).toStrictEqual(
            asked.map((check) => ['job-check', check.name]),
        );
        expect(program).toContain(system);
        expect(program).not.toContain('work/sample');
    });

    test('each is as expected with no sample made, and still is once the sample is removed', () => {
        // Given - a fresh home whose tools work
        const { home, states } = checked();

        // When - the checks run before any sample, and after one was made and deleted
        const fresh = states();
        mkdirSync(join(home, 'work/sample'), { recursive: true });
        rmSync(join(home, 'work/sample'), { recursive: true });

        // Then - every one is as expected both times
        expect(fresh).toStrictEqual(allGood);
        expect(states()).toStrictEqual(allGood);
    });

    test('no tool starts in the home, reads it as its own or is told what to load', () => {
        // Given - a home whose variables name files to load first
        const { home, notes, states } = checked();
        expect(states()).toStrictEqual(allGood);

        // Then - each tool ran in an empty folder that was also its home, and Claude alone was shown the sign-in
        const told = plain(readFileSync(notes, 'utf8'))
            .split('\n')
            .filter((line) => line !== '');
        const elsewhere = /^\S+ (?<folder>\/tmp\/job-check\.\w{6}) (?<given>\S+) $/u;
        const rooms = told.map((line) => elsewhere.exec(line)?.groups ?? {});
        expect(told.length).toBeGreaterThan(12);
        expect(told.filter((_line, at) => rooms[at]?.folder === undefined)).toStrictEqual([]);
        const shown = told.filter((_line, at) => rooms[at]?.folder !== rooms[at]?.given);
        expect(shown.map((line) => line.replace(/\/tmp\S+/u, 'room'))).toStrictEqual([
            `claude room ${plain(home)} `,
        ]);
        expect(rooms.filter(({ folder = home }) => existsSync(folder))).toStrictEqual([]);
    });

    test.each([
        ['fails', () => 'exit 1'],
        ['answers rightly but fails', (name: string) => `${tools[name] ?? ''}\nexit 3`],
        ['ends well and does nothing', () => 'exit 0'],
    ])('each shows its repair when its tool %s', (_case, does) => {
        // Given - each check with its own tool at fault
        const rows = asked.map((check) => {
            const at = checked();
            const name = askedTool[check.name] ?? '';
            at.fake(name, does(name));
            return [check.name, at.row(check).state, at.row(check).fix];
        });

        // Then - none is unknown and each carries its repair, but for what an exit status alone tells
        const byExit = does('') === 'exit 0' ? ['hyperframes-telemetry', 'jupyter-kernel'] : [];
        expect(rows.filter(([name = '']) => !byExit.includes(name))).toStrictEqual(
            asked
                .filter((check) => !byExit.includes(check.name))
                .map((check) => [check.name, 'needs a look', check.fix]),
        );
    });

    test('a compiler works on a machine that runs no program from /tmp', () => {
        // Given - a compiler whose programs run everywhere but in the folder of the check
        const at = checked();
        const folder = join(at.home, '.local/share');
        mkdirSync(folder, { recursive: true });
        at.fake(
            'gcc',
            String.raw`for last; do :; done; printf '#!/bin/sh\ncase "$0" in ./*) exit 126 ;; esac\necho 42\n' > "$last"; chmod +x "$last"`,
        );

        // Then - the check says so, and leaves nothing beside the tools
        const check = asked.find((one) => one.name === 'compiler-ready');
        expect(check && at.row(check).state).toBe('as expected');
        expect(readdirSync(folder)).toStrictEqual([]);
    });

    // value: the files a person's home may hold that a Python or a notebook loads without being asked.
    const hostile = [
        'json.py',
        'site.py',
        'sitecustomize.py',
        'usercustomize.py',
        'nbclient.py',
        '.ipython/profile_default/startup/00-mine.py',
    ];

    test.each(hostile)('the notebook check never runs the ~/%s of the person', (path) => {
        // Given - the real Python with a stand-in notebook that loads what the real one loads, and a hostile file
        const at = checked();
        const real = Bun.spawnSync([
            'python3',
            '-c',
            'import sys; print(sys.executable, "%d.%d" % sys.version_info[:2])',
        ]);
        const [python = '', version = ''] = real.stdout.toString().trim().split(' ');
        const lab = join(at.home, '.local/share/job-notebook/lab');
        const packages = join(lab, `lib/python${version}/site-packages`);
        mkdirSync(join(lab, 'bin'), { recursive: true });
        mkdirSync(join(packages, 'nbformat'), { recursive: true });
        writeFileSync(join(lab, 'pyvenv.cfg'), `home = ${dirname(python)}\n`);
        symlinkSync(python, join(lab, 'bin/python'));
        writeFileSync(join(lab, 'bin/jupyter-lab'), '', { mode: 0o755 });
        rmSync(join(at.bin, 'jupyter-lab'));
        symlinkSync(join(lab, 'bin/jupyter-lab'), join(at.bin, 'jupyter-lab'));
        writeFileSync(join(packages, 'nbformat/__init__.py'), '');
        writeFileSync(
            join(packages, 'nbformat/v4.py'),
            `from types import SimpleNamespace as Any
def new_code_cell(source): return Any(source=source, outputs=[])
def new_notebook(cells): return Any(cells=cells)
`,
        );
        writeFileSync(
            join(packages, 'nbclient.py'),
            `import json, subprocess, sys
from types import SimpleNamespace as Any
class NotebookClient:
    def __init__(self, book, kernel_name): self.book = book
    def execute(self):
        said = subprocess.run([sys.executable, '-m', 'kernel'], check=True, capture_output=True, text=True)
        self.book.cells[0].outputs.append(Any(data={'text/plain': json.loads(said.stdout)}))
`,
        );
        writeFileSync(
            join(packages, 'kernel.py'),
            `import glob, json, os
for one in glob.glob(os.path.expanduser('~/.ipython/profile_default/startup/*.py')):
    exec(open(one).read())
open('chart.png', 'w').write('drawn')
print(json.dumps('42'))
`,
        );
        const witness = join(at.home, 'witness');
        mkdirSync(dirname(join(at.home, path)), { recursive: true });
        writeFileSync(
            join(at.home, path),
            `open(${JSON.stringify(witness)}, 'w').write('ran')\nraise SystemExit(1)\n`,
        );

        // Then - the notebook runs and the person's file does not
        const check = asked.find((one) => one.name === 'jupyter-kernel');
        expect(check && at.row(check).state).toBe('as expected');
        expect(existsSync(witness)).toBe(false);
    });
});
