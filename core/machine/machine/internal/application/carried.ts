import { createHash } from 'node:crypto';

import type { Stream } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { unreached } from '../../contract/modes.ts';
import { mark } from '../domain/leftovers.ts';
import { unsummed } from '../domain/scripts.ts';
import type { Said, Shell } from './gateway/guest.ts';

// value: a folder a copy carries: the archive of the folders and files it holds, each by a clean path below it, how
// many they are, the bytes its files hold, its own bits of permission, the name it was read by, and whether its bytes
// were held to a sum as they were read.
export type Folder = {
    readonly bytes: Uint8Array;
    readonly entries: number;
    readonly folder: true;
    readonly mode: number;
    readonly name: string;
    readonly size: number;
    readonly summed: boolean;
};

// value: what a copy carries: a folder, or a file in parts, read as they are written so a big one fills no memory, its
// sum `-` when the machine it is read in could make none.
export type Load = Folder | (Stream & { readonly folder: false; readonly name: string });

export const sumless = '-';

// value: the shell of a machine a copy goes through, and the name this engine gives what a copy runs there.
export type Reached = { readonly own: string; readonly shell: Shell };

// value: whether a command was killed, by its session or under its shell, and so took nothing away of what it laid.
export function killed(said: Said): boolean {
    return said.exit < 0 || said.exit > 128;
}

// value: what a script says for the person, whether the copy went or not, a sentence each.
export function noted(said: Said): readonly string[] {
    return said.errors
        .split('\n')
        .filter((line) => line.startsWith(mark))
        .map((line) => line.slice(mark.length).trim());
}

export function words(said: Said): Error {
    const why = said.errors.replaceAll(mark, '').trim();
    return new Error(why === '' ? 'the command was cut before it said why' : why);
}

// value: what is said of what was read, when no sum was made of it where it was.
export function unproved(load: Load): readonly string[] {
    return (load.folder ? load.summed : load.sum !== sumless) ? [] : [unsummed];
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
// any others fails at its end, before who writes them says that they are whole. The last part is handed only once they
// are proved, so who takes them, even one the failure does not reach, never holds as many bytes as it was promised.
export async function* proved(
    given: Stream,
    refused: (error: unknown) => Error,
): AsyncGenerator<Uint8Array> {
    const sum = createHash('sha256');
    let size = 0;
    let last: Uint8Array = new Uint8Array();
    try {
        for await (const part of given.parts()) {
            size += part.length;
            sum.update(part);
            if (last.length > 0) {
                yield last;
            }
            last = part;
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
    if (given.sum !== sumless && sum.digest('hex') !== given.sum) {
        throw refused(new Error('it changed while it was read: copy it again'));
    }
    if (last.length > 0) {
        yield last;
    }
}
