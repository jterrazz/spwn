import { declare } from '../../configuration/configuration.ts';
import { reference } from '../generator.ts';

describe('reference', () => {
    test('testTheReferenceIsBuiltFromTheSectionsAndShowsNoSecret', () => {
        const page = reference('demo', 'configuration.yaml', [
            declare('depot', 'How depot runs.', {
                images: {
                    default: '.spwn/images',
                    help: 'where images are kept',
                    json: 'images',
                    kind: 'text',
                },
                token: { help: 'what signs it in', json: 'token', kind: 'text', secret: true },
            }),
        ]);
        for (const line of [
            '## depot\n\nHow depot runs.\n\n',
            '- `depot.images` (text, default `.spwn/images`), set by `SPWN_DEPOT_IMAGES`: where images are kept.\n',
            '- `depot.token` (text, a secret, never printed), set by `SPWN_DEPOT_TOKEN`: what signs it in.\n',
            '- `SPWN_DEPOT_IMAGES`\n- `SPWN_DEPOT_TOKEN`\n',
        ]) {
            expect(page).toContain(line);
        }
    });
});
