import { marker } from '../../../../../kernel/secret/value.ts';
import { unsaid } from '../line.ts';

describe('line', () => {
    test('testALineThatCannotBeReadSaysWhy: a page whose line cannot be read says why in its place', () => {
        // Given - a page whose line was refused
        const cause = new Error('the room is dark');

        // When - its line is said
        const line = unsaid('lamp', 'Lamp', cause);

        // Then - it says why it could not be read
        expect(line).toStrictEqual({
            page: 'lamp',
            says: 'could not be read: the room is dark',
            title: 'Lamp',
        });
    });

    test('testALineThatCannotBeReadSaysNoSecretOfWhy: what refused the line is screened of a secret', () => {
        // Given - a refusal that carries a token
        const token = `ghp_${'A1b2C3d4E5'.repeat(4)}`;

        // When - its line is said
        const line = unsaid('lamp', 'Lamp', new Error(`the registry refused ${token}`));

        // Then - the token is withheld
        expect(line).toStrictEqual({
            page: 'lamp',
            says: `could not be read: the registry refused ${marker}`,
            title: 'Lamp',
        });
    });
});
