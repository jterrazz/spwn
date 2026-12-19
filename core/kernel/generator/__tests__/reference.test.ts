import { declare } from '../../configuration/configuration.ts';
import { reference } from '../generator.ts';

describe('reference', () => {
    test('testTheReferenceIsBuiltFromTheSectionsAndShowsNoSecret', () => {
        // Given - a section with a text that has a default and a secret
        const depot = declare('depot', 'How depot runs.', {
            images: {
                default: '.spwn/images',
                help: 'where images are kept',
                json: 'images',
                kind: 'text',
            },
            token: { help: 'what signs it in', json: 'token', kind: 'text', secret: true },
        });

        // When - the reference is built from it
        const page = reference('demo', 'configuration.yaml', [depot]);

        // Then - the page names its section, both keys with their variables, and the secret shows no value
        expect(page).toContain('## depot\n\nHow depot runs.\n\n');
        expect(page).toContain(
            '- `depot.images` (text, default `.spwn/images`), set by `SPWN_DEPOT_IMAGES`: where images are kept.\n',
        );
        expect(page).toContain(
            '- `depot.token` (text, a secret, never printed), set by `SPWN_DEPOT_TOKEN`: what signs it in.\n',
        );
        expect(page).toContain('- `SPWN_DEPOT_IMAGES`\n- `SPWN_DEPOT_TOKEN`\n');
    });

    test('aSecretDeclaredWithADefaultNeverShowsItsDefault', () => {
        // Given - a secret declared with a default, which a sound section never has
        const depot = declare('depot', 'How depot runs.', {
            token: {
                default: 'hunter2',
                help: 'what signs it in',
                json: 'token',
                kind: 'text',
                secret: true,
            },
        });

        // When - the reference is built from it
        const page = reference('demo', 'configuration.yaml', [depot]);

        // Then - the default is nowhere on the page, and the key is a secret never printed
        expect(page).not.toContain('hunter2');
        expect(page).toContain('(text, a secret, never printed)');
    });
});
