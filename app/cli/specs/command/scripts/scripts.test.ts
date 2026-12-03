import { describe, expect, test } from 'vitest';

import { bash, fish, zsh } from '../../../infrastructure/outbound/terminal/scripts.generated.ts';
import { template } from './__setup__/emit.ts';

describe('scripts', () => {
    // invariant: the module the command line imports holds each shell's template byte for byte as its file, the one
    // the Go oracle embeds: a template changed and not generated again is red here.
    test('the generated module holds each completion template as its file, byte for byte', () => {
        // Given - each shell's constant in the module, and its file
        const held = [bash, fish, zsh];
        const files = [template('bash'), template('fish'), template('zsh')];

        // Then - the two are the same, byte for byte
        expect(held).toStrictEqual(files);
    });
});
