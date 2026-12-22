import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
    around,
    structural,
    witness,
} from '../../../../kernel/generator/__tests__/__setup__/around.ts';
import { generate, print } from '../../../../kernel/schema/schema.ts';
import { document } from '../../../manifest.ts';

const file = fileURLToPath(new URL('../../../manifest.schema.json', import.meta.url));

// value: how many manifests are drawn from the description: every key of it is written in one of them.
const drawn = 12;

describe('judged', () => {
    // invariant: what an editor says of a manifest is what the reading says of it, but for the rules across its keys,
    // which the schema names and does not say.
    test.each(Array.from({ length: drawn }, (_, seed) => [seed]))(
        'the committed schema and the reading say the same of drawn manifest %i and of every one a change away',
        (seed) => {
            // Given - the schema an editor reads, a manifest drawn from the description, and each one a change away
            const schema: unknown = JSON.parse(readFileSync(file, 'utf8'));
            const manifest: unknown = Bun.YAML.parse(print(generate(document, seed)));
            const near = [manifest, ...around(manifest)];

            // Then - the reading takes the manifest and refuses some beside it, and the schema judges none otherwise
            expect(structural(document, manifest)).toBe(true);
            expect(near.every((one) => structural(document, one))).toBe(false);
            expect(witness(document, schema, near)).toBeUndefined();
        },
    );
});
