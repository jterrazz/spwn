import { conformances } from '@spwn/core/engine/extensiontest';
import { servers } from '@spwn/extensions/servers';

describe('api', () => {
    test('testTheExtensionConformsToTheAPI: servers conforms to every concept of the API', async () => {
        // Given - the extension, and each concept of the API
        const concepts = conformances(servers());

        // When - each concept is run on it
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of concepts) {
            const said = await refusals();
            if (said.length > 0) {
                refused[name] = said;
            }
        }

        // Then - none says anything against it
        expect(refused).toStrictEqual({});
    });
});
