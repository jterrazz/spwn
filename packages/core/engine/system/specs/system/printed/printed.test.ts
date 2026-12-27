import { untexted } from '../../../contract/printed.ts';

describe('printed', () => {
    test.each<[string, readonly number[], boolean]>([
        ['nothing', [], false],
        ['a text of every language', [...new TextEncoder().encode('café 影 \u{1F3AC}')], false],
        ['the letter U+FFFD, written as itself', [0xef, 0xbf, 0xbd], false],
        ['a letter in Latin-1', [0x63, 0x61, 0x66, 0xe9], true],
        ['a mark of UTF-8 at its start, which text drops', [0xef, 0xbb, 0xbf, 0x61], true],
        ['a letter cut', [0x61, 0xc3], true],
    ])('%s is told as bytes only when its text is not it', (_, printed, told) => {
        // Given - what a program printed, and the same read as text
        const bytes = Uint8Array.from(printed);
        const output = new TextDecoder().decode(bytes);

        // When - it is asked whether the text is what was printed
        const kept = untexted({ bytes, output });

        // Then - the bytes are kept where it is not
        expect(kept).toStrictEqual(told ? { bytes } : {});
    });
});
