import { createHash } from 'node:crypto';

import { plistOf, titled } from '../__setup__/titled.ts';

const code = 2048;
const end = 4096;
const directory = end + 20;
const hashes = directory + 44;

// value: a small program of a Mac: one segment of code whose one section begins at `from`, and a signature that holds
// the hash of its one page.
function program(from = code): Uint8Array {
    const bytes = new Uint8Array(hashes + 32);
    const view = new DataView(bytes.buffer);
    const put = (at: number, ...words: readonly number[]): void => {
        for (const [index, word] of words.entries()) {
            view.setUint32(at + index * 4, word, true);
        }
    };
    put(0, 0xfe_ed_fa_cf, 0x01_00_00_0c, 0, 2, 2, 152 + 16);
    put(32, 0x19, 152);
    bytes.set(new TextEncoder().encode('__TEXT'), 40);
    put(32 + 64, 1);
    bytes.set(new TextEncoder().encode('__text'), 104);
    put(104 + 48, from);
    put(184, 0x1d, 16, end, hashes + 32 - end);
    view.setUint32(end, 0xfa_de_0c_c0);
    view.setUint32(end + 8, 1);
    view.setUint32(end + 16, directory - end);
    view.setUint32(directory, 0xfa_de_0c_02);
    view.setUint32(directory + 16, hashes - directory);
    view.setUint32(directory + 28, 1);
    view.setUint32(directory + 32, end);
    bytes.set([32, 2, 0, 12], directory + 36);
    bytes.fill(7, code, end);
    return bytes;
}

const text = (held: Uint8Array): string => Buffer.from(held).toString('latin1');

describe('titled', () => {
    test('a program says the name of its app, its code unmoved and its signature true again', () => {
        // Given - a program that holds no name
        const before = program();

        // When - it is titled
        const { program: made, refused } = titled(before, 'Spwn');

        // Then - it holds the words macOS reads, no identifier, and the hash of the page as it is now
        expect([refused, made.length]).toStrictEqual([undefined, before.length]);
        expect(text(made)).toContain(plistOf('Spwn'));
        expect(text(made)).not.toContain('CFBundleIdentifier');
        expect(text(made.subarray(code, end))).toBe(text(before.subarray(code, end)));
        const page = createHash('sha256').update(made.subarray(0, end)).digest();
        expect(text(made.subarray(hashes, hashes + 32))).toBe(text(page));
    });

    test('a program titled already, and one of another system, are left as they are', () => {
        // Given - a titled program, and one that is no program of a Mac
        const made = titled(program(), 'Spwn').program;
        const other = new TextEncoder().encode('\u007FELF and the rest of a program of Linux');

        // Then - neither moves a byte
        expect(titled(made, 'Spwn')).toStrictEqual({ program: made });
        expect(titled(other, 'Spwn')).toStrictEqual({ program: other });
    });

    test('a program with other words, or with no room for them, is refused and left as it is', () => {
        // Given - a program that says another name, and one whose code follows its commands
        const named = titled(program(), 'Other').program;
        const full = program(220);

        // Then - each is refused with its cause
        expect(titled(named, 'Spwn')).toStrictEqual({
            program: named,
            refused: 'it already holds other words of its own',
        });
        expect(titled(full, 'Spwn')).toStrictEqual({
            program: full,
            refused: 'its commands leave no room for them before its code',
        });
    });
});
