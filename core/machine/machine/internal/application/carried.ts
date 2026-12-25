import { createHash } from 'node:crypto';

import type { Stream } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { sourceChanged } from '../../contract/big.ts';
import { lost } from '../../contract/cancelled.ts';
import { unreached } from '../../contract/modes.ts';
import { mark as sign } from '../domain/leftovers.ts';
import { unsummed } from '../domain/scripts.ts';
import type { Said, Shell } from './gateway/guest.ts';
import type { Marked } from './marks.ts';

// value: a folder a copy carries: the archive of the folders and files it holds, each by a clean path below it, how
// many they are, the bytes its files hold, its own bits of permission, the name it was read by, and whether its bytes
// were held to a sum as they were read, and what is said of its reading.
export type Folder = {
    readonly bytes: Uint8Array;
    readonly entries: number;
    readonly folder: true;
    readonly mode: number;
    readonly name: string;
    readonly notes?: readonly string[];
    readonly size: number;
    readonly summed: boolean;
};

// value: what a copy carries: a folder, or a file in parts, read as they are written so a big one fills no memory, its
// sum `-` when the machine it is read in could make none.
export type Load = Folder | (Stream & { readonly folder: false; readonly name: string });

export const sumless = '-';

// value: the shell of a machine a copy goes through, and the name of what that copy lays there.
export type Reached = { readonly mark: Marked; readonly shell: Shell };

// value: whether a command was killed, by its session or under its shell, and so took nothing away of what it laid.
export function killed(said: Said): boolean {
    return said.exit < 0 || said.exit > 128;
}

// invariant: a copy is forgotten only when its script answered and named nothing of it as left: any other stays written
// down, so what it may have left is known again.
export async function forgotten(context: Context, mark: Marked, said: Said): Promise<void> {
    if (!killed(said) && !said.errors.includes(mark.id)) {
        await mark.gone(context);
    }
}

// value: what a script says for the person, whether the copy went or not, a sentence each.
export function noted(said: Said): readonly string[] {
    return said.errors
        .split('\n')
        .filter((line) => line.startsWith(sign))
        .map((line) => line.slice(sign.length).trim());
}

export function words(said: Said): Error {
    const why = said.errors.replaceAll(sign, '').trim();
    const reasoned = said.errors
        .split('\n')
        .some((line) => !line.startsWith(sign) && line.trim() !== '');
    return new Error(
        reasoned ? why : ['the command was cut before it said why', why].join('\n').trim(),
    );
}

// value: what is said of what was read: what its machine said, and when no sum was made of it where it was.
export function unproved(load: Load): readonly string[] {
    const notes = load.folder ? (load.notes ?? []) : [];
    return (load.folder ? load.summed : load.sum !== sumless) ? notes : [unsummed, ...notes];
}

export function summed(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: a command run in a machine through its shell: one that could not run is the machine lost, for the reason
// seen, said before anything else, and an input that failed on its way is the failure it says.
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
        if (failure(error) !== undefined) {
            throw error;
        }
        const why = error instanceof Error ? error.message : String(error);
        throw lost.of(`${asked.machine}: ${why}`);
    }
}

// invariant: the parts of a file are the bytes it was said to hold, by their size and their sum: a reading that ends on
// any others fails at its end, before who writes them says that they are whole. The last part is handed only once they
// are proved, so who takes them, even one the failure does not reach, never holds as many bytes as it was promised.
// `altered` says a file that changed as it was read, which is no failure of what reads it.
export async function* proved(
    given: Stream,
    refused: (error: unknown) => Error,
    altered = refused,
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
        const code = failure(error)?.mode.code;
        throw code === unreached.code || code === sourceChanged.code ? error : refused(error);
    }
    if (size !== given.size) {
        throw altered(
            new Error(
                `${String(size)} of its ${String(given.size)} bytes were read`,
            ),
        );
    }
    if (given.sum !== sumless && sum.digest('hex') !== given.sum) {
        throw altered(new Error('its bytes are no longer the ones it held'));
    }
    if (last.length > 0) {
        yield last;
    }
}
