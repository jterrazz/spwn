import { accept, atHome, effect, named } from '../setting.ts';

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

    test("a setting's step is handed to the machine's /bin/sh by its absolute path, never a sh found on a PATH (plan amendment 204)", () => {
        // Given - the words of a step

        // When - they are made the words a machine runs
        const [shell, ...rest] = atHome(['git', 'config', 'x']);

        // Then - the shell is named from the root, the step's words last and untouched
        expect([shell, rest.slice(-3)]).toStrictEqual(['/bin/sh', ['git', 'config', 'x']]);
    });
});
