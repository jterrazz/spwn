import { conformances } from '@spwn/core/engine/extensiontest';

import { automations } from '../../../extension.ts';

describe('conforms', () => {
    test('testTheExtensionConformsToTheAPI: every concept of the API the extension gives holds', async () => {
        // Given - the extension
        const e = automations();

        // When - each concept of the API is judged
        const refused: string[] = [];
        for (const [name, refusals] of conformances(e)) {
            const said = await refusals();
            refused.push(...said.map((one) => `${name}: ${one}`));
        }

        // Then - none refuses it
        expect(refused).toStrictEqual([]);
    });
});
