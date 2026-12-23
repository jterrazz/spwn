import { resolve } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';
import { judged, lacking, none, workflow } from './__setup__/planted.ts';
import { unplayed } from './__setup__/played.ts';

const root = resolve(import.meta.dir, '../../..');

function said(...argv: readonly string[]): string {
    const ran = Bun.spawnSync([...argv], { cwd: root });
    if (ran.exitCode !== 0) {
        throw new Error(ran.stderr.toString());
    }
    return ran.stdout.toString();
}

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

    test('a file no command of a job reaches is red, whatever leaves it out', () => {
        // Given - a suite of a folder no target names, one an ignore pattern leaves, one of a real tier, one of Rust
        const specification = "import { cell } from '@spwn/test/cell';\ncell();\n";
        const found = judged({
            'core/b/b.spec.ts': "import { b } from './b.specification.ts';\n",
            'core/b/b.specification.ts': specification,
            'native/c/c_test.rs': '#[test]\nfn c() {}\n',
            'other/d.test.ts': '',
            'specs/left/e.test.ts': '',
        });

        // Then - each is named
        expect(judged({})).toStrictEqual([]);
        expect(found).toStrictEqual(
            [
                'core/b/b.spec.ts',
                'native/c/c_test.rs',
                'other/d.test.ts',
                'specs/left/e.test.ts',
            ].map((file) => lacking(file, none)),
        );
    });

    test('a suite its job skips is red, a Mac one until a job of a Mac runs it', () => {
        // Given - a suite of a marked guest, and one of a Mac, run on Linux, then on both
        const suites = {
            'core/g/g.test.ts': "import { onGuest } from './guest.ts';\n",
            'core/m/m.test.ts':
                "const onAMac = process.platform === 'darwin' ? describe : describe.skip;\n",
        };
        const mac = workflow(
            '    mac:\n        runs-on: macos-26\n        steps:\n            - run: |\n                  set -e\n                  bun test core/m/m.test.ts\n',
        );
        const guest = lacking(
            'core/g/g.test.ts',
            'its suites of a marked guest are skipped by the job that runs it',
        );

        // Then - the guest's is red both times, the Mac's the first alone
        expect(judged(suites)).toStrictEqual([
            guest,
            lacking('core/m/m.test.ts', 'its tests of a Mac are skipped by the job that runs it'),
        ]);
        expect(judged({ ...suites, '.github/workflows/mac.yaml': mac })).toStrictEqual([guest]);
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

    test('the words the workflow of the real tiers marks its runner with are ones the cell takes', () => {
        // Given - the words it echoes, on a day, and the form a marker is read by
        const files = filesOnDisk(root);
        const written = files.read('.github/workflows/real.yaml') ?? '';
        const marks = [
            ...written.matchAll(
                /echo "(?<words>[^"]*), \$\(date -u \+%F\)" \| sudo tee \/var\/tmp\/spwn-proof-guest$/gmu,
            ),
        ];
        const form = files.read('packages/test/cell/src/linux/marker.regex')?.trim() ?? '';

        // Then - each of its two jobs writes them, and they are taken
        expect(
            marks.map((one) =>
                new RegExp(`^(?:${form})$`, 'u').test(`${one.groups?.words ?? ''}, 2026-12-23`),
            ),
        ).toStrictEqual([true, true]);
    });
});
