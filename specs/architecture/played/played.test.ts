import { resolve } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';
import { judged, lacking, none, workflow } from './__setup__/planted.ts';
import { unplayed, unplayedFile } from './__setup__/played.ts';

const root = resolve(import.meta.dir, '../../..');

function said(...argv: readonly string[]): string {
    const ran = Bun.spawnSync([...argv], { cwd: root });
    if (ran.exitCode !== 0) {
        throw new Error(ran.stderr.toString());
    }
    return ran.stdout.toString();
}

// value: a workflow of one job on a system, which marks its runner or does something else, then runs every suite.
const on = (system: string, mark: string): Readonly<Record<string, string>> => ({
    '.github/workflows/real.yaml': workflow(
        `    real:\n        runs-on: ${system}\n        steps:\n            - run: |\n                  ${mark}\n                  bun test ./packages/core\n`,
    ),
});

describe('played', () => {
    test('every file of tests of the tree is run whole by a job, or is listed under who runs it and why', () => {
        // Given - the files git holds, the workflows, and what make would run for each target of a job
        const found = unplayed({
            files: filesOnDisk(root),
            recipe: (target) => said('make', '-n', target),
            tracked: said('git', 'ls-files').split('\n'),
        });

        // Then - none is silent, and no line of the list is stale
        expect(found).toStrictEqual([]);
    });

    test('the sheet no job runs is left out by every target a job of a marked Mac makes', () => {
        // Given - the file only a person runs, and the targets that reach its folder on a Mac
        const unseen = 'packages/core/engine/system/specs/system/unseen/unseen.test.ts';
        const targets = ['mac-test', 'mac-door', 'kernel-cases'];

        // When - each is read for the lines that run tests
        const left = targets.map((target) =>
            said('make', '-n', target)
                .split('\n')
                .filter((line) => /route\.ts (?:test|guest) /u.test(line))
                .map((line) => line.includes(`--path-ignore-patterns='${unseen}'`)),
        );

        // Then - each runs tests, and leaves that file by its path
        expect(left).toStrictEqual([[true], [true], [true]]);
    });

    test('a file no command of a job reaches is red, whatever leaves it out', () => {
        // Given - a suite of a folder no target names, one an ignore pattern leaves, one of a real tier, one of Rust
        const specification = "import { cell } from '@spwn/test/cell';\ncell();\n";
        const found = judged({
            'packages/core/b/b.spec.ts': "import { b } from './b.specification.ts';\n",
            'packages/core/b/b.specification.ts': specification,
            'packages/native/c/c_test.rs': '#[test]\nfn c() {}\n',
            'other/d.test.ts': '',
            'specs/left/e.test.ts': '',
        });

        // Then - each is named
        expect(judged({})).toStrictEqual([]);
        expect(found).toStrictEqual(
            [
                'packages/core/b/b.spec.ts',
                'packages/native/c/c_test.rs',
                'other/d.test.ts',
                'specs/left/e.test.ts',
            ].map((file) => lacking(file, none)),
        );
    });

    test('a target that runs tests and that no job makes is red, though a job runs its files, until it is listed', () => {
        // Given - the same suite run by three targets: one a job makes, one it makes first, one nobody makes
        const makefile = {
            Makefile: [
                'ROUTE := bun packages/test/route/route.ts',
                'test: bun rust ## Every test\n\t$(ROUTE) test ./packages/core',
                'rust:\n\tcd native/a && cargo test',
                'mac: mac-test ## Each of a Mac',
                'mac-test: bun ## On a Mac\n\t$(ROUTE) test ./packages/core',
                'app: ## Built\n\tbun build packages/core/a',
                '',
            ].join('\n'),
        };
        const left = 'make mac-test: no job of .github/workflows makes it';

        // Then - the one nobody makes is named, a listed one is not, and a line of one a job makes is stale
        expect(judged(makefile)).toStrictEqual([
            `${left}: give it one, or name it in ${unplayedFile} under who runs it and why no job does`,
        ]);
        expect(
            judged({ ...makefile, [unplayedFile]: 'a person: by hand\n    make mac-test\n' }),
        ).toStrictEqual([]);
        expect(
            judged({
                ...makefile,
                [unplayedFile]: 'a person: by hand\n    make mac-test\n    make rust\n',
            }),
        ).toHaveLength(1);
    });

    test('a target that runs tests by a script, or by a script of that script, is red when no job makes it', () => {
        // Given - one that starts tests two scripts away, one by a program, one whose script only speaks of tests
        const found = judged({
            Makefile: [
                'far:\n\tbash tools/far.sh',
                'near:\n\tbun tools/near.ts',
                'quiet:\n\tbun tools/quiet.ts',
                '',
            ].join('\n'),
            'tools/far.sh': 'exec bash "$(dirname "$0")/run.sh"\n',
            'tools/near.ts': "Bun.spawnSync(['bun', 'test', './packages/core']);\n",
            'tools/quiet.ts': '// value: what bun test leaves\n',
            'tools/run.sh': 'bun test ./packages/core\n',
        });

        // Then - the first two are named
        expect(found.map((line) => line.split(':')[0])).toStrictEqual(['make far', 'make near']);
    });

    test('a suite its job skips is red, until a job of its host runs it', () => {
        // Given - suites of a guest, of one system's guest, of the real kernel and of a Mac
        const suites = {
            'packages/core/g/g.test.ts': "onGuest('g', () => {});\n",
            'packages/core/k/k.test.ts': "    test.each(realKernels())('k', () => {});\n",
            'packages/core/l/l.test.ts':
                "const onLinux = process.platform === 'linux' ? onGuest : describe.skip;\n",
            'packages/core/m/m.test.ts':
                "const onAMac = process.platform === 'darwin' ? describe : describe.skip;\n",
            'packages/core/n/n.test.ts': 'const onMac = mac ? onGuest : describe.skip;\n',
        };
        const mark = 'echo "a mark" | sudo tee /var/tmp/spwn-proof-guest';
        const lost = (added: Readonly<Record<string, string>>): readonly string[] =>
            judged({ ...suites, ...added }).map((line) => line.split(' ')[0] ?? '');

        // Then - each is named with what is skipped, and a job counts for the suites of its own host alone
        expect(judged(suites)).toStrictEqual(
            [
                ['g', 'suites of a marked guest'],
                ['k', 'suites of a marked guest'],
                ['l', 'suites of a marked guest of Linux'],
                ['m', 'tests of a Mac'],
                ['n', 'suites of a marked guest of macOS'],
            ].map(([name = '', what = '']) =>
                lacking(
                    `packages/core/${name}/${name}.test.ts`,
                    `its ${what} are skipped by the job that runs it`,
                ),
            ),
        );
        expect(lost(on('ubuntu-24.04-arm', mark))).toStrictEqual([
            'packages/core/m/m.test.ts:',
            'packages/core/n/n.test.ts:',
        ]);
        expect(lost(on('macos-26', mark))).toStrictEqual(['packages/core/l/l.test.ts:']);
        expect(lost(on('macos-26', 'true'))).toHaveLength(4);
    });

    test('a test of Rust its job ignores is red, until a marked job runs the ignored ones of its module', () => {
        // Given - a crate a job runs, with a test ignored but on a marked guest, and jobs that run ignored tests
        const crate = {
            '.github/workflows/mac.yaml': workflow(
                '    native:\n        runs-on: macos-26\n        steps:\n            - run: cd packages/native/c && cargo test\n',
            ),
            'packages/native/c/c_test.rs':
                '#[test]\n#[ignore = "runs on a marked guest alone"]\nfn c() {}\n',
        };
        const marked = (module: string): readonly string[] =>
            judged({
                ...crate,
                ...on(
                    'macos-26',
                    `echo "a mark" | sudo tee /var/tmp/spwn-proof-guest\n                  cd packages/native/c && cargo test ${module} -- --ignored`,
                ),
            });
        const skipped = lacking(
            'packages/native/c/c_test.rs',
            'its suites of a marked guest are skipped by the job that runs it',
        );

        // Then - it is named until its own module is run on a marked runner
        expect([judged(crate), marked('d_test'), marked('c_test')]).toStrictEqual([
            [skipped],
            [skipped],
            [],
        ]);
    });

    test('a test that returns where no marker is is red, listed or not, and one that throws there is not', () => {
        // Given - a test of Rust and three of TypeScript that leave by themselves, and one that refuses
        const found = judged({
            'packages/core/a/early.test.ts':
                "test('a', () => {\n    if (!guest(guestMarker)) {\n        return;\n    }\n});\n",
            'packages/core/a/named.test.ts': "test('a', () => {\n    if (!marked) return;\n});\n",
            'packages/core/a/noted.test.ts':
                "test('a', () => {\n    if (!existsSync('/var/tmp/spwn-proof-guest')) {\n        // no guest\n        return;\n    }\n});\n",
            'packages/core/a/refused.test.ts':
                "test('a', () => {\n    if (!guest(guestMarker)) {\n        throw new Error('refused');\n    }\n});\n",
            'packages/native/c/c_test.rs':
                '#[test]\nfn c() {\n    if !Path::new("/var/tmp/spwn-proof-guest").exists() {\n        return;\n    }\n}\n',
            [unplayedFile]: 'nobody: no job runs the crate\n    packages/native/c/c_test.rs\n',
        });

        // Then - each that leaves is named, the one of the list too
        expect(found.map((line) => line.split(': ').slice(0, 2).join(': '))).toStrictEqual(
            [
                'packages/core/a/early.test.ts',
                'packages/core/a/named.test.ts',
                'packages/core/a/noted.test.ts',
                'packages/native/c/c_test.rs',
            ].map(
                (file) =>
                    `${file}: a test returns where no marker is, so it passes there without running`,
            ),
        );
    });

    test('a workflow a tag or a hand starts runs nothing for a pull request', () => {
        // Given - a suite only the workflow of the releases runs
        const job =
            '    test:\n        runs-on: macos-26\n        steps:\n            - run: bun test other/d.test.ts\n';
        const found = judged({
            '.github/workflows/publish.yaml': workflow(job, "push:\n        tags: ['v*']"),
            'other/d.test.ts': '',
        });

        // Then - it is red
        expect(found).toStrictEqual([lacking('other/d.test.ts', none)]);
    });

    test('a job the day alone starts runs nothing for a pull request nor for main', () => {
        // Given - a suite only a job of the day runs, in a workflow a pull request starts
        const job =
            "    test:\n        if: github.event_name == 'schedule'\n        steps:\n            - run: bun test other/d.test.ts\n";
        const found = judged({
            '.github/workflows/mac.yaml': workflow(job),
            'other/d.test.ts': '',
        });

        // Then - it is red
        expect(found).toStrictEqual([lacking('other/d.test.ts', none)]);
    });

    test('the words the workflow of the real tiers marks its runner with are ones the cell takes, in each job', () => {
        // Given - the words it echoes, on a day, and the form a marker is read by
        const files = filesOnDisk(root);
        const written = files.read('.github/workflows/real.yaml') ?? '';
        const marks = [
            ...written.matchAll(
                /echo "(?<words>[^"]*), \$\(date -u \+%F\)" \| sudo tee \/var\/tmp\/spwn-proof-guest$/gmu,
            ),
        ];
        const form = files.read('packages/test/cell/src/linux/marker.regex')?.trim() ?? '';

        // Then - every job of it that takes the tree writes them, and they are taken
        expect(marks).toHaveLength(written.split('uses: actions/checkout@').length - 1);
        expect(
            marks.filter(
                (one) =>
                    !new RegExp(`^(?:${form})$`, 'u').test(
                        `${one.groups?.words ?? ''}, 2026-12-23`,
                    ),
            ),
        ).toStrictEqual([]);
    });
});
