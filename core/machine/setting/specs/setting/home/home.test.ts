import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { atHome } from '../../../internal/domain/setting.ts';

// value: the words of a step run as a machine runs a setting's step, through this computer's own `/bin/sh` started in
// `/`, with the HOME given or none: its exit and what it printed.
function ranAtHome(
    home: string | undefined,
    words: readonly string[],
): { exit: number; output: string } {
    const done = Bun.spawnSync([...atHome(words)], {
        cwd: '/',
        env: { PATH: '/usr/bin:/bin', ...(home === undefined ? {} : { HOME: home }) },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return { exit: done.exitCode, output: done.stdout.toString() };
}

describe('home', () => {
    test("a setting's step runs in a real /bin/sh from the user's home wherever it starts, its words read by no shell, and ends 70 with nothing run when HOME is none, no folder or absent (plan amendment 204)", () => {
        // Given - a home of the proof's own, a file where a home would be, and a path to nothing
        const made = mkdtempSync(join(tmpdir(), 'guest-bin-home-'));
        const home = realpathSync(made);
        try {
            const file = join(home, 'file');
            writeFileSync(file, '');

            // When - a step that says where it runs and words a shell would read are run from `/`, then with no home
            const at = ranAtHome(home, ['pwd']);
            const literal = ranAtHome(home, ['printf', '%s|', '$(id)', '*', "it's"]);
            const own = ranAtHome(home, ['/bin/sh', '-c', 'exit 3']);
            const homeless = [undefined, '', file, join(home, 'none')].map((one) =>
                ranAtHome(one, ['printf', 'ran']),
            );

            // Then - the home, every word as given, the step's own exit, and 70 with nothing run for each homeless one
            expect([at, literal, own, homeless]).toStrictEqual([
                { exit: 0, output: `${home}\n` },
                { exit: 0, output: "$(id)|*|it's|" },
                { exit: 3, output: '' },
                [1, 2, 3, 4].map(() => ({ exit: 70, output: '' })),
            ]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });
});
