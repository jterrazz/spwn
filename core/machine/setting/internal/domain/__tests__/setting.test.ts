import { accept, effect } from '../setting.ts';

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
});
