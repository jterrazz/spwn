import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { accept, atHome, effect, named } from '../setting.ts';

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

function refusal(run: () => void): string {
    try {
        run();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('setting', () => {
    test('testASettingThatListsItsValuesTakesNoOther: a value outside the list is refused, and a setting that lists none takes any', () => {
        // Given - a setting that lists two values, and one that lists none
        const zone = { name: 'timezone', values: ['utc', 'europe/paris'] };

        // When - each is handed a value
        const said = [
            refusal(() => {
                accept(zone, 'utc');
            }),
            refusal(() => {
                accept(zone, 'mars');
            }),
            refusal(() => {
                accept({ name: 'hostname', values: [] }, 'anything');
            }),
        ];

        // Then - the unlisted value alone is refused
        expect(said).toStrictEqual(['', 'settings.bad-value: timezone=mars', '']);
    });

    test('testTheEffectSaysEachStepInOrder: no step says what became of the value, and steps are said in order', () => {
        // Given - no step, then two

        // When - the effect is said
        const said = [effect([], 'kept'), effect(['stop the clock', 'set it'], 'kept')];

        // Then - each says what was done
        expect(said).toStrictEqual(['kept', 'stop the clock, then set it']);
    });

    test('testASettingIsNamedInLowercaseWordsAndDashes: a name of the rule is taken, any other is no setting', () => {
        // Given - names that fit the rule, then names that do not
        const sound = ['a', 'git-signing', '0clock', 'x'.repeat(63)];
        const unsound = ['Timezone', '-zone', 'time_zone', '../zone', 'zone.x', 'x'.repeat(64)];

        // When - each is named
        const said = [...sound, ...unsound].map((one) =>
            refusal(() => {
                named(one);
            }),
        );

        // Then - the sound names are taken, and each other is refused as no setting the store holds
        expect(said).toStrictEqual([
            ...sound.map(() => ''),
            ...unsound.map((one) => `settings.unknown-setting: ${one}`),
        ]);
    });

    test("a setting's step is handed to the machine's /bin/sh by its absolute path, never a `sh` found on a PATH (plan amendment 204)", () => {
        // Given - the words of a step

        // When - they are made the words a machine runs
        const [shell, ...rest] = atHome(['git', 'config', 'x']);

        // Then - the shell is named from the root, the step's words last and untouched
        expect([shell, rest.slice(-3)]).toStrictEqual(['/bin/sh', ['git', 'config', 'x']]);
    });

    test("a setting's step runs in a real /bin/sh from the user's home wherever it starts, its words read by no shell, and ends 70 with nothing run when HOME is none, no folder or absent (plan amendment 204)", () => {
        // Given - a home of the proof's own, a file where a home would be, and a path to nothing
        const home = realpathSync(mkdtempSync(join(tmpdir(), 'guest-bin-home-')));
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
