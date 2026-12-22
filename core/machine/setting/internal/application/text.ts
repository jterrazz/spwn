import { noFile, noFolder, tooLarge } from '../../../../engine/system/contract/errors.ts';
import type { Seen } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Block } from '../../../../plugin/block.ts';
import type { Outcome } from '../domain/block.ts';
import type { HomeFiles } from './gateway/contract.ts';

// value: the bound of a file of the home a block is written in.
export const most = 1_048_576;

// value: one file a block changes: what was read of it, and what it holds once the block is in or out.
export type Change = {
    readonly block: Block;
    readonly was: string;
    readonly seen: Seen;
    readonly there: boolean;
    is: string;
    outcome: Outcome | undefined;
    wrote: boolean;
};

// value: whether the door said the name is not there, the file or a folder on its way.
function missing(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function readable(line: Uint8Array): boolean {
    try {
        decoder.decode(line);
        return true;
    } catch {
        return false;
    }
}

function linesOf(bytes: Uint8Array): readonly Uint8Array[] {
    const lines: Uint8Array[] = [];
    let from = 0;
    for (let end = bytes.indexOf(10); end !== -1; end = bytes.indexOf(10, from)) {
        lines.push(bytes.subarray(from, end));
        from = end + 1;
    }
    return [...lines, bytes.subarray(from)];
}

// value: whether the bytes may all be Latin-1: none is one that Latin-1 gives no letter, and nothing past ASCII already
// reads as UTF-8, which a conversion would spoil.
function latin(bytes: Uint8Array): boolean {
    const loose = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    const kept = Buffer.from(bytes).includes(Buffer.from('\u{FFFD}'));
    return (
        !kept &&
        !/[^\0-\u{7F}\u{FFFD}]/u.test(loose) &&
        !bytes.some((byte) => byte >= 0x80 && byte < 0xa0)
    );
}

// value: whether a file opens with the mark of UTF-16, and is it whole: every letter of it below U+0250, so no line in
// another encoding was added to it, which a conversion would spoil.
function wideOf(bytes: Uint8Array): 'no' | 'part' | 'whole' {
    const [first, second] = bytes;
    const little = first === 0xff && second === 0xfe;
    if (!little && !(first === 0xfe && second === 0xff)) {
        return 'no';
    }
    try {
        const text = new TextDecoder(little ? 'utf-16le' : 'utf-16be', { fatal: true }).decode(
            bytes,
        );
        return /[\0\u{250}-\u{10FFFF}]/u.test(text) ? 'part' : 'whole';
    } catch {
        return 'part';
    }
}

// value: a file that is no text Spwn could write back, by a NUL in it or by bytes that are no UTF-8: the numbers of the
// lines at fault, never what they hold, and whether the file may be Latin-1 or is UTF-16.
export class TextError extends Error {
    readonly latin: boolean;
    readonly lines: readonly number[];
    override readonly name = 'TextError';
    readonly nul: boolean;
    readonly wide: ReturnType<typeof wideOf>;

    constructor(bytes: Uint8Array) {
        const nul = bytes.includes(0);
        super(`managed text must ${nul ? 'contain no NUL' : 'be valid UTF-8'}`);
        this.nul = nul;
        this.latin = latin(bytes);
        this.wide = wideOf(bytes);
        this.lines = linesOf(bytes).flatMap((line, at) =>
            (nul ? line.includes(0) : !readable(line)) ? [at + 1] : [],
        );
    }
}

export const encoder = new TextEncoder();

// invariant: the one rule of the text of a managed file, held by what is read and by what is about to be written, so
// Spwn never writes a file it could not read back.
export function managedText(bytes: Uint8Array): string {
    if (bytes.byteLength > most) {
        throw tooLarge.of('managed text must fit in 1 MiB');
    }
    if (bytes.includes(0)) {
        throw new TextError(bytes);
    }
    try {
        return decoder.decode(bytes);
    } catch {
        throw new TextError(bytes);
    }
}

export async function read(context: Context, home: HomeFiles, block: Block): Promise<Change> {
    const empty = { block, is: '', outcome: undefined, wrote: false };
    try {
        const got = await home.read(context, block.file, most);
        const was = managedText(got.bytes);
        return { ...empty, seen: got.seen, there: true, was };
    } catch (error) {
        if (missing(error)) {
            return { ...empty, seen: { sum: '', there: false }, there: false, was: '' };
        }
        throw error;
    }
}
