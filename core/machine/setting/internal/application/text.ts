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

// value: a file that is no text Spwn could write back, by a NUL in it or by bytes that are no UTF-8.
export class TextError extends Error {
    override readonly name = 'TextError';
    readonly nul: boolean;

    constructor(nul: boolean) {
        super(`managed text must ${nul ? 'contain no NUL' : 'be valid UTF-8'}`);
        this.nul = nul;
    }
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export const encoder = new TextEncoder();

// invariant: the one rule of the text of a managed file, held by what is read and by what is about to be written, so
// Spwn never writes a file it could not read back.
export function managedText(bytes: Uint8Array): string {
    if (bytes.byteLength > most) {
        throw tooLarge.of('managed text must fit in 1 MiB');
    }
    if (bytes.includes(0)) {
        throw new TextError(true);
    }
    try {
        return decoder.decode(bytes);
    } catch {
        throw new TextError(false);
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
