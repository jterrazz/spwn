import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// outside: the numbers of a 64-bit Mach-O of one processor and of the signature it carries, as `mach-o/loader.h` and
// `kern/cs_blobs.h` name them.
const machine = 0xfe_ed_fa_cf;
const segmentCommand = 0x19;
const signatureCommand = 0x1d;
const superBlob = 0xfa_de_0c_c0;
const codeDirectory = 0xfa_de_0c_02;
const headerSize = 32;
const segmentSize = 72;
const sectionSize = 80;
const hashes: Readonly<Record<number, string>> = {
    1: 'sha1',
    2: 'sha256',
    3: 'sha256',
    4: 'sha384',
};

type Titled = { readonly program: Uint8Array; readonly refused?: string };

type Command = { readonly at: number; readonly kind: number; readonly size: number };

// invariant: it names no identifier: the signature's own, `<id>.engine`, stays the one identity of the program.
export function plistOf(app: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>CFBundleName</key><string>${app}</string><key>CFBundleDisplayName</key><string>${app}</string></dict></plist>\n`;
}

function word(bytes: Uint8Array, at: number): string {
    return Buffer.from(bytes.subarray(at, at + 16))
        .toString('latin1')
        .replace(/\0+$/u, '');
}

function commandsOf(view: DataView): readonly Command[] {
    const commands: Command[] = [];
    let at = headerSize;
    for (let left = view.getUint32(16, true); left > 0; left -= 1) {
        const size = view.getUint32(at + 4, true);
        commands.push({ at, kind: view.getUint32(at, true), size });
        at += size;
    }
    return commands;
}

// value: where its sections begin.
function sectionsOf(view: DataView, segment: Command): readonly number[] {
    return Array.from(
        { length: view.getUint32(segment.at + 64, true) },
        (_, index) => segment.at + segmentSize + index * sectionSize,
    );
}

// invariant: a signature holds the hash of each page of the program, so the pages written are hashed again in each of
// its directories: a Mac runs the program as it ran it before, whether or not an identity signs it after.
function sealedAgain(bytes: Uint8Array, view: DataView, signature: Command, end: number): void {
    const blob = view.getUint32(signature.at + 8, true);
    if (view.getUint32(blob) !== superBlob) {
        return;
    }
    for (let index = 0; index < view.getUint32(blob + 8); index += 1) {
        const at = blob + view.getUint32(blob + 16 + index * 8);
        const algorithm = hashes[view.getUint8(at + 37)];
        if (view.getUint32(at) !== codeDirectory || algorithm === undefined) {
            continue;
        }
        const size = view.getUint8(at + 36);
        const page = 2 ** view.getUint8(at + 39);
        const limit = view.getUint32(at + 32);
        for (let slot = 0; slot * page < end; slot += 1) {
            const held = bytes.subarray(slot * page, Math.min((slot + 1) * page, limit));
            const hash = createHash(algorithm).update(held).digest().subarray(0, size);
            bytes.set(hash, at + view.getUint32(at + 16) + slot * size);
        }
    }
}

function written(bytes: Uint8Array, view: DataView, text: Command, plist: Uint8Array): number {
    const commandsEnd = headerSize + view.getUint32(20, true);
    const section = text.at + text.size;
    bytes.copyWithin(section + sectionSize, section, commandsEnd);
    bytes.fill(0, section, section + sectionSize);
    const at = commandsEnd + sectionSize;
    bytes.set(new TextEncoder().encode('__info_plist'), section);
    bytes.set(new TextEncoder().encode('__TEXT'), section + 16);
    view.setBigUint64(section + 32, view.getBigUint64(text.at + 24, true) + BigInt(at), true);
    view.setBigUint64(section + 40, BigInt(plist.length), true);
    view.setUint32(section + 48, at, true);
    view.setUint32(text.at + 4, text.size + sectionSize, true);
    view.setUint32(text.at + 64, view.getUint32(text.at + 64, true) + 1, true);
    view.setUint32(20, commandsEnd - headerSize + sectionSize, true);
    bytes.set(plist, at);
    return at + plist.length;
}

// invariant: macOS names the program that asks for a finger or a password by the words the program holds, and by the
// name of its file when it holds none. The words are laid in the room the linker leaves between the commands of the
// program and its code: nothing else of it moves, neither its file's name nor its length. A program of another system
// is left as it is, and so is one that holds its words already.
export function titled(program: Uint8Array, app: string): Titled {
    const bytes = Uint8Array.from(program);
    const view = new DataView(bytes.buffer);
    if (bytes.length < headerSize || view.getUint32(0, true) !== machine) {
        return { program };
    }
    const commands = commandsOf(view);
    const segments = commands.filter(({ kind }) => kind === segmentCommand);
    const text = segments.find(({ at }) => word(bytes, at + 8) === '__TEXT');
    if (text === undefined) {
        return { program, refused: 'it holds no segment of code' };
    }
    const sections = segments.flatMap((segment) => sectionsOf(view, segment));
    const plist = new TextEncoder().encode(plistOf(app));
    const held = sections.find((at) => word(bytes, at) === '__info_plist');
    if (held !== undefined) {
        const from = view.getUint32(held + 48, true);
        const own = Buffer.from(plist).equals(bytes.subarray(from, from + plist.length));
        return own ? { program } : { program, refused: 'it already holds other words of its own' };
    }
    const code = sections.map((at) => view.getUint32(at + 48, true)).filter((at) => at > 0);
    const needs = headerSize + view.getUint32(20, true) + sectionSize + plist.length;
    if (needs > Math.min(...code)) {
        return { program, refused: 'its commands leave no room for them before its code' };
    }
    const end = written(bytes, view, text, plist);
    const signature = commandsOf(view).find(({ kind }) => kind === signatureCommand);
    if (signature !== undefined) {
        sealedAgain(bytes, view, signature, end);
    }
    return { program: bytes };
}

if (import.meta.main) {
    const [path = '', app = ''] = process.argv.slice(2);
    const read = readFileSync(path);
    const made = titled(read, app);
    if (made.refused !== undefined) {
        process.stderr.write(
            `refused: ${path} cannot say it is ${app}, so macOS would name its file when it asks for a finger: ${made.refused}\n`,
        );
        process.exitCode = 1;
    } else if (made.program !== read) {
        writeFileSync(path, made.program);
    }
}
