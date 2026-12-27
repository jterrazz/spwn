import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../__setup__/titled.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'titled-'));

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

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

// value: a program once it was told to say it is `app`, and why it was refused.
function titled(before: Uint8Array, app = 'Spwn'): { made: Uint8Array; said: string } {
    const path = join(scratch, 'program');
    writeFileSync(path, before);
    const run = Bun.spawnSync([process.execPath, script, path, app]);
    return { made: new Uint8Array(readFileSync(path)), said: run.stderr.toString() };
}

describe('titled', () => {
    test('a program says the name of its app, its code unmoved and its signature true again', () => {
        // Given - a program that holds no name
        const before = program();

        // When - it is titled
        const { made, said } = titled(before);

        // Then - it holds the words macOS reads, no identifier, and the hash of the page as it is now
        expect([said, made.length]).toStrictEqual(['', before.length]);
        expect(text(made)).toMatch(/<key>CFBundleName<\/key>\s*<string>Spwn<\/string>/u);
        expect(text(made)).not.toContain('CFBundleIdentifier');
        expect(text(made.subarray(code, end))).toBe(text(before.subarray(code, end)));
        const page = createHash('sha256').update(made.subarray(0, end)).digest();
        expect(text(made.subarray(hashes, hashes + 32))).toBe(text(page));
    });

    test('a program titled already, and one of another system, are left as they are', () => {
        // Given - a titled program, and one that is no program of a Mac
        const { made } = titled(program());
        const other = new TextEncoder().encode('\u007FELF and the rest of a program of Linux');

        // Then - neither moves a byte
        expect(titled(made)).toStrictEqual({ made, said: '' });
        expect(titled(other)).toStrictEqual({ made: other, said: '' });
    });

    test('a program with other words, or with no room for them, is refused and left as it is', () => {
        // Given - a program that says another name, and one whose code follows its commands
        const named = titled(program(), 'Other').made;
        const full = program(220);

        // When - each is told to say it is Spwn
        const [other, tight] = [titled(named), titled(full)];

        // Then - each is refused with its cause
        expect([other.made, tight.made]).toStrictEqual([named, full]);
        expect(other.said).toContain('it already holds other words of its own');
        expect(tight.said).toContain('its commands leave no room for them before its code');
    });
});
