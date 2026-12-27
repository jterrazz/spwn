import { createHash } from 'node:crypto';
import {
    chmodSync,
    readFileSync,
    realpathSync,
    renameSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';

import { channels } from '../../../packages/core/kernel/program/channels.ts';

// outside: the numbers of a 64-bit Mach-O of one processor and of the signature it carries, as `mach-o/loader.h` and
// `kern/cs_blobs.h` name them.
const machine = 0xfe_ed_fa_cf;
const segmentCommand = 0x19;
const signatureCommand = 0x1d;
const superBlob = 0xfa_de_0c_c0;
const codeDirectory = 0xfa_de_0c_02;
const signerBlob = 0xfa_de_0b_01;
const blobHead = 8;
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
function plistOf(app: string): string {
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

// value: where the blobs of a signature that are of the kind given begin. A blob may be the last eight bytes of the
// program, as the empty one `codesign` leaves for a signer when it signs ad hoc, so nothing past its head is read here.
function blobsOf(view: DataView, signature: Command | undefined, kind: number): readonly number[] {
    const blob = signature === undefined ? 0 : view.getUint32(signature.at + 8, true);
    if (signature === undefined || view.getUint32(blob) !== superBlob) {
        return [];
    }
    return Array.from(
        { length: view.getUint32(blob + 8) },
        (_, index) => blob + view.getUint32(blob + 16 + index * 8),
    ).filter((at) => view.getUint32(at) === kind);
}

// invariant: a signature holds the hash of each page of the program, so the pages written are hashed again in each of
// its directories: a Mac runs the program as it ran it before, whether or not an identity signs it after.
function sealedAgain(bytes: Uint8Array, view: DataView, directory: number, end: number): void {
    const algorithm = hashes[view.getUint8(directory + 37)];
    if (algorithm === undefined) {
        return;
    }
    const size = view.getUint8(directory + 36);
    const page = 2 ** view.getUint8(directory + 39);
    const limit = view.getUint32(directory + 32);
    for (let slot = 0; slot * page < end; slot += 1) {
        const held = bytes.subarray(slot * page, Math.min((slot + 1) * page, limit));
        const hash = createHash(algorithm).update(held).digest().subarray(0, size);
        bytes.set(hash, directory + view.getUint32(directory + 16) + slot * size);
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

// invariant: a program says the app it was built as, whatever channel signs it after: the words of a build of any
// channel are its own and stay.
function saysAnApp(bytes: Uint8Array, view: DataView, held: number): boolean {
    const from = view.getUint32(held + 48, true);
    return Object.values(channels).some(({ app }) => {
        const plist = Buffer.from(plistOf(app));
        return plist.equals(bytes.subarray(from, from + plist.length));
    });
}

// value: why the words cannot be laid in a program that holds none.
function hindered(view: DataView, sections: readonly number[], needs: number): string | undefined {
    const signature = commandsOf(view).find(({ kind }) => kind === signatureCommand);
    if (blobsOf(view, signature, signerBlob).some((at) => view.getUint32(at + 4) > blobHead)) {
        return 'an identity signed it without them, and they would break its signature; build it again';
    }
    const code = sections.map((at) => view.getUint32(at + 48, true)).filter((at) => at > 0);
    return needs > Math.min(...code)
        ? 'its commands leave no room for them before its code'
        : undefined;
}

// invariant: macOS names the program that asks for a finger or a password by the words the program holds, and by the
// name of its file when it holds none. The words are laid in the room the linker leaves between the commands of the
// program and its code: nothing else of it moves, neither its file's name nor its length. A program of another system
// is left as it is, and so is one that holds the words of a build already.
function titled(program: Uint8Array, app: string): Titled {
    const bytes = Uint8Array.from(program);
    const view = new DataView(bytes.buffer);
    if (bytes.length < headerSize || view.getUint32(0, true) !== machine) {
        return { program };
    }
    const segments = commandsOf(view).filter(({ kind }) => kind === segmentCommand);
    const text = segments.find(({ at }) => word(bytes, at + 8) === '__TEXT');
    if (text === undefined) {
        return { program, refused: 'it holds no segment of code' };
    }
    const sections = segments.flatMap((segment) => sectionsOf(view, segment));
    const held = sections.find((at) => word(bytes, at) === '__info_plist');
    if (held !== undefined) {
        return saysAnApp(bytes, view, held)
            ? { program }
            : { program, refused: 'it already holds other words, of no build of Spwn' };
    }
    const plist = new TextEncoder().encode(plistOf(app));
    const needs = headerSize + view.getUint32(20, true) + sectionSize + plist.length;
    const refused = hindered(view, sections, needs);
    if (refused !== undefined) {
        return { program, refused };
    }
    const end = written(bytes, view, text, plist);
    const signature = commandsOf(view).find(({ kind }) => kind === signatureCommand);
    for (const directory of blobsOf(view, signature, codeDirectory)) {
        sealedAgain(bytes, view, directory, end);
    }
    return { program: bytes };
}

// invariant: a program is replaced whole, by a file written beside it with its mode, or not touched: a write that fails
// leaves the program as it was and nothing beside it.
function placed(path: string, program: Uint8Array): void {
    const file = realpathSync(path);
    const beside = `${file}.titled`;
    try {
        writeFileSync(beside, program);
        chmodSync(beside, statSync(file).mode);
        renameSync(beside, file);
    } catch (error) {
        rmSync(beside, { force: true });
        throw error;
    }
}

// value: why the program at a path cannot say it is the app given, nothing when it can.
function refusal(path: string, app: string): string | undefined {
    try {
        const read = readFileSync(path);
        const made = titled(read, app);
        if (made.refused === undefined && made.program !== read) {
            placed(path, made.program);
        }
        return made.refused;
    } catch (error) {
        return error instanceof RangeError
            ? 'it is cut short, so its commands cannot be read'
            : String(error);
    }
}

if (import.meta.main) {
    const [path = '', app = ''] = process.argv.slice(2);
    const refused = refusal(path, app);
    if (refused !== undefined) {
        process.stderr.write(
            `refused: ${path} cannot say it is ${app}, so macOS would name its file when it asks for a finger: ${refused}\n`,
        );
        process.exitCode = 1;
    }
}
