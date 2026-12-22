import {
    link,
    noFile,
    noFolder,
    notAFile,
    notOwner,
    tooLarge,
    twoNames,
} from '../../../../engine/system/contract/errors.ts';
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

// value: whether the file is there and is no file Spwn may change, as its door or its text says.
const unfit = new Set([link, notAFile, notOwner, tooLarge, twoNames].map((mode) => mode.code));

class TextError extends Error {
    override readonly name = 'TextError';
}

export function unmanageable(error: unknown): boolean {
    return error instanceof TextError || unfit.has(held(error)?.mode.code ?? '');
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export const encoder = new TextEncoder();

// invariant: the one rule of the text of a managed file, held by what is read and by what is about to be written, so
// Spwn never writes a file it could not read back.
export function managedText(bytes: Uint8Array): string {
    if (bytes.byteLength > most || bytes.includes(0)) {
        throw new TextError('managed text must fit in 1 MiB and contain no NUL');
    }
    try {
        return decoder.decode(bytes);
    } catch {
        throw new TextError('managed text must be valid UTF-8');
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
