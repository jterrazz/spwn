import { effect } from '../../../machines/plugins/git-signing/effect.ts';
import { refusal } from '../../__setup__/said.ts';

describe('onoff', () => {
    test('testSigningIsOnOrOffAndNothingElse', () => {
        // Given - a value that is neither on nor off

        // When - it is handed to the effect
        const said = refusal(() => effect().set?.('maybe'));

        // Then - it is refused in the sentence of the two values
        expect(said).toBe('it is `on` or `off`');
    });
});
