import { join } from 'node:path';

const root = join(import.meta.dir, '..', '..', '..');

async function text(path: string): Promise<string> {
    return await Bun.file(join(root, path)).text();
}

// value: the lines of a file that run something, its comments and blank lines left out.
function run(written: string): readonly string[] {
    return written
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#'));
}

// invariant: no release is built whose memory moved with no step to bring the last release's forward: the script that
// builds the app installed on a Mac, either channel's (`build-app.sh`, which `build-next.sh` and `build-release.sh`
// run), checks the ledger of releases first, before it builds a program, and the check is the make target that runs
// the memory's own `released`.
describe('released', () => {
    test('the release build checks the ledger of releases before anything is built', async () => {
        // Given - the lines the release build runs, for each channel the one script
        const lines = run(await text('apps/desktop/specs/bench/build-app.sh'));
        const called = await Promise.all(
            ['build-next.sh', 'build-release.sh'].map(
                async (name) => await text(`apps/desktop/specs/bench/${name}`),
            ),
        );
        expect(called.map((script) => script.includes('/build-app.sh" '))).toStrictEqual([
            true,
            true,
        ]);

        // When - the check and the first build are found
        const checked = lines.findIndex((line) => line.includes('make -s memory-released'));
        const built = lines.findIndex(
            (line) => line.includes('make -s ') && !line.includes('make -s memory-released'),
        );

        // Then - the check runs, and before the build
        expect([checked !== -1, checked < built]).toStrictEqual([true, true]);
    });

    test('the check is the make target that runs the ledger of the memory', async () => {
        // Given - the Makefile
        const written = await text('Makefile');
        const lines = written.split('\n');

        // When - the target and its recipe are read
        const at = lines.findIndex((line) => line.startsWith('memory-released:'));
        const recipe = lines[at + 1]?.trim() ?? '';

        // Then - it runs the check of the memory's releases
        expect([at !== -1, recipe]).toStrictEqual([
            true,
            'bun specs/architecture/memory/__setup__/released.ts',
        ]);
    });
});
