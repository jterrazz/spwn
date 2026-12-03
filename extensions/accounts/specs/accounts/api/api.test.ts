import { conformances } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';

describe('api', () => {
    test('testTheExtensionConformsToTheAPI: accounts conforms to every concept of the API', async () => {
        // Given - the extension, and each concept of the API
        const concepts = conformances(accounts());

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
