import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { example } from '../../specs/extensiontest/__fixtures__/example.ts';
import { manifest, status, validate } from '../host.ts';

const written = resolve(import.meta.dir, '../../../../extensions/example/extension.yaml');

describe('manifest', () => {
    test('the specimen is held, and its manifest is the one the oracle wrote for it, byte for byte', () => {
        // Given - the specimen the proofs of the host run on
        const e = example();

        // Then - the core holds it, it is living, and it writes the manifest Go wrote
        expect(validate(e)).toBeUndefined();
        expect(status(e)).toBe('living');
        expect(manifest(e)).toBe(readFileSync(written, 'utf8'));
    });
});
