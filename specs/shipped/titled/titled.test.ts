import { createHash } from 'node:crypto';
import {
    chmodSync,
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

// value: the same program as codesign leaves it: its signature holds a second blob, the signer's, the last bytes of the
// file, which has a head and nothing else when it signed ad hoc.
function codesigned(signer = ''): Uint8Array {
    const before = program();
    const blob = before.length + 8;
    const made = new Uint8Array(blob + 8 + signer.length);
    const view = new DataView(made.buffer);
    made.set(before);
    made.copyWithin(directory + 8, directory, before.length);
    view.setUint32(184 + 12, made.length - end, true);
    view.setUint32(end + 8, 2);
    view.setUint32(end + 16, directory + 8 - end);
    view.setUint32(end + 20, 0x1_00_00);
    view.setUint32(end + 24, blob - end);
    view.setUint32(blob, 0xfa_de_0b_01);
    view.setUint32(blob + 4, 8 + signer.length);
    made.set(new TextEncoder().encode(signer), blob + 8);
    return made;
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

    test('a program keeps the words of the build that made it, whatever channel signs it after', () => {
        // Given - a program built as the release, and one built as the next
        const built = ['Spwn', 'Spwn Next'].map((app) => ({
            made: titled(program(), app).made,
            other: app === 'Spwn' ? 'Spwn Next' : 'Spwn',
        }));

        // When - each is told to say it is the other
        const after = built.map(({ made, other }) => titled(made, other));

        // Then - neither is refused, nor moves a byte
        expect(after).toStrictEqual(built.map(({ made }) => ({ made, said: '' })));
    });

    test('a program codesign signed ad hoc is titled as one its linker signed', () => {
        // Given - a program whose signature ends with the empty blob of a signer
        const before = codesigned();

        // When - it is titled
        const { made, said } = titled(before);

        // Then - it holds the words, and the hash of its page as it is now
        expect(said).toBe('');
        expect(text(made)).toContain('<string>Spwn</string>');
        const page = createHash('sha256').update(made.subarray(0, end)).digest();
        expect(text(made.subarray(hashes + 8, hashes + 40))).toBe(text(page));
    });

    test('a program with other words, no room, an identity or no end is refused in words and left as it is', () => {
        // Given - words of no build, code right after the commands, a signature by an identity, and a file cut short
        const other = titled(program()).made;
        other.set(new TextEncoder().encode('Else'), text(other).indexOf('Spwn'));
        const given = [other, program(220), codesigned('an identity'), program().subarray(0, 100)];

        // When - each is told to say it is Spwn
        const answers = given.map((before) => titled(before));

        // Then - each is left as it is, and says its cause
        expect(answers.map(({ made }) => text(made))).toStrictEqual(given.map(text));
        expect(answers.map(({ said }) => said.split(': ').at(-1))).toStrictEqual([
            'it already holds other words, of no build of Spwn\n',
            'its commands leave no room for them before its code\n',
            'an identity signed it without them, and they would break its signature; build it again\n',
            'it is cut short, so its commands cannot be read\n',
        ]);
    });

    test('a write that fails leaves the program as it was, and one that ends keeps its mode', () => {
        // Given - a program nobody may write, in a folder closed then open
        const folder = join(scratch, 'closed');
        const path = join(folder, 'program');
        mkdirSync(folder);
        writeFileSync(path, program(), { mode: 0o555 });
        chmodSync(folder, 0o555);

        // When - it is titled in each
        const closed = Bun.spawnSync([process.execPath, script, path, 'Spwn']);
        const kept = text(readFileSync(path));
        chmodSync(folder, 0o755);
        const open = Bun.spawnSync([process.execPath, script, path, 'Spwn']);

        // Then - the first is refused with nothing moved, the second leaves one file of the same mode
        expect([closed.exitCode, open.exitCode]).toStrictEqual([1, 0]);
        expect(closed.stderr.toString()).toStartWith(`refused: ${path} cannot say it is Spwn`);
        expect(kept).toBe(text(program()));
        expect(readdirSync(folder)).toStrictEqual(['program']);
        expect(statSync(path).mode % 0o1000).toBe(0o555);
    });
});

// value: the cases only a Mac runs, its own codesign and its own kernel reading a program that ships.
const onAMac = process.platform === 'darwin' ? describe : describe.skip;

// invariant: on a Mac, make sign takes any program it is given that a build made, of either channel, signed or not, once
// or twice, and leaves one that says its app, that codesign accepts and that runs.
onAMac('titled on a Mac', () => {
    test('make sign titles the program make darwin built, signed by its linker or by codesign, and it runs', () => {
        // Given - the command line built here, which holds no words, as it is and signed ad hoc by codesign
        const tree = fileURLToPath(new URL('../../../', import.meta.url));
        const linked = join(scratch, 'linked');
        const resigned = join(scratch, 'resigned');
        const programs = [linked, resigned];
        for (const file of programs) {
            copyFileSync(join(tree, '.artifacts/bun/darwin-arm64/spwn'), file);
        }
        const codesign = '/usr/bin/codesign';
        const hardened = [
            '--options',
            'runtime',
            '--entitlements',
            'apps/engine/engine.entitlements',
        ];
        Bun.spawnSync([codesign, '--force', '-s', '-', ...hardened, resigned], { cwd: tree });

        // When - make sign signs each for one channel, then for the other, in a HOME that holds no identity
        const env = { HOME: scratch, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` };
        const make = ['make', '--no-print-directory', '-s', '-C', tree, 'sign'];
        const signed = programs.flatMap((file) =>
            ['release', 'next'].map((channel) =>
                Bun.spawnSync([...make, `PROGRAM=${file}`, `CHANNEL=${channel}`], { env }),
            ),
        );
        const verified = programs.map((file) =>
            Bun.spawnSync([codesign, '--verify', '--strict', file]),
        );
        const ran = programs.map((file) => Bun.spawnSync([file, '--version'], { env }));

        // Then - each is taken, says the app it was signed as first, verifies and runs
        expect(signed.map((run) => run.stderr.toString())).toStrictEqual(['', '', '', '']);
        expect([...signed, ...verified, ...ran].every((run) => run.exitCode === 0)).toBe(true);
        const heads = programs.map((file) => text(readFileSync(file).subarray(0, 16_384)));
        expect(heads.every((head) => head.includes('<string>Spwn</string>'))).toBe(true);
    }, 120_000);
});
