import { conformances } from '@spwn/core/engine/extensiontest';

import { ports } from '../../../extension.ts';

describe('conforms', () => {
    test.each(conformances(ports()))(
        'testTheExtensionConformsToTheAPI: %s',
        async (_concept, refusals) => {
            // Given - the extension, as the program lists it

            // When - the concept is judged
            const refused = await refusals();

            // Then - the concept holds it, with nothing to refuse
            expect(refused).toStrictEqual([]);
        },
    );
});
