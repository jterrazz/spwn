import { createHash } from 'node:crypto';

import type { Stream } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { unreached } from '../../contract/modes.ts';
import type { Said, Shell } from './gateway/guest.ts';

// value: a folder a copy carries: the archive of the folders and files it holds, each by a clean path below it, how
// many they are, the bytes its files hold, and the name it was read by.
export type Folder = {
    readonly bytes: Uint8Array;
    readonly entries: number;
    readonly folder: true;
    readonly name: string;
    readonly size: number;
};

// value: what a copy carries: a folder, or a file in parts, read as they are written so a big one fills no memory, its
// sum `-` when the machine it is read in could make none.
export type Load = Folder | (Stream & { readonly folder: false; readonly name: string });

const unsummed = '-';

export function words(said: Said): Error {
    return new Error(said.errors.trim());
}

export function summed(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: a command run in a machine through its shell: one that could not run is the machine unreached, and an input
// that failed on its way is the failure it says.
export async function ran(
    context: Context,
    shell: Shell,
    asked: {
        readonly input?: AsyncIterable<Uint8Array> | Uint8Array;
        readonly machine: string;
        readonly words: readonly string[];
    },
): Promise<Said> {
    try {
        return await shell.run(context, asked.words, asked.input);
    } catch (error) {
        throw failure(error) === undefined ? unreached.because(asked.machine, error) : error;
    }
}

// invariant: the parts of a file are the bytes it was said to hold, by their size and their sum: a reading that ends on
// any others fails at its end, before who writes them says that they are whole.
export async function* proved(
    given: Stream,
    refused: (error: unknown) => Error,
): AsyncGenerator<Uint8Array> {
    const sum = createHash('sha256');
    let size = 0;
    try {
        for await (const part of given.parts()) {
            size += part.length;
            sum.update(part);
            yield part;
        }
    } catch (error) {
        throw failure(error)?.mode.code === unreached.code ? error : refused(error);
    }
    if (size !== given.size) {
        throw refused(
            new Error(
                `${String(size)} of ${String(given.size)} bytes were read: it was cut or changed`,
            ),
        );
    }
    if (given.sum !== unsummed && sum.digest('hex') !== given.sum) {
        throw refused(new Error('it changed while it was read: copy it again'));
    }
}
