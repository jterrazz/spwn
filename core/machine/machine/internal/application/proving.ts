import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { sourceChanged } from '../../contract/big.ts';
import { unreached } from '../../contract/modes.ts';
import { chunk, noFile, nothingThere } from '../domain/copy.ts';
import { prover, reader } from '../domain/scripts.ts';
import { ran, words } from './carried.ts';
import type { Said, Shell } from './gateway/guest.ts';
import { settled } from './halted.ts';

const decoder = new TextDecoder();

// value: a file of a machine: where it is, how many bytes it holds, and what its machine said of it.
type From = {
    readonly at: string;
    readonly machine: string;
    readonly said: string;
    readonly size: number;
};

// value: a file of a machine read in parts of 512 KiB, up to the size it was said to hold.
export async function* parted(
    context: Context,
    shell: Shell,
    { at, machine, size }: Omit<From, 'said'>,
    altered: (why: string) => Error,
): AsyncGenerator<Uint8Array> {
    let left = size;
    for (let part = 0; left > 0; part += 1) {
        const said = await ran(context, shell, {
            machine,
            words: ['sh', '-c', reader, 'sh', at, String(part)],
        });
        if (said.exit === noFile) {
            throw altered(nothingThere);
        }
        if (said.exit !== 0) {
            throw words(said);
        }
        const bytes = said.output.subarray(0, left);
        yield bytes;
        left -= bytes.length;
        if (bytes.length < chunk) {
            return;
        }
    }
}

function answered(said: Said, altered: (why: string) => Error): string {
    if (said.exit === noFile) {
        throw altered(nothingThere);
    }
    if (said.exit !== 0) {
        throw words(said);
    }
    return decoder.decode(said.output).trim();
}

// invariant: the parts of a machine's file are one state of it, or they fail at their end, before who writes them says
// that they are whole: by their size, by the sum its machine makes of it while they go, and by what it says of the file
// once they went, which is what it said before them. The machine sums it beside, so the first part waits for no sum; who
// leaves the parts, by a cancel or a failure, ends that sum in the machine too. `unsummed` is told of a machine that
// makes none.
export async function* proving(
    context: Context,
    shell: Shell,
    from: From,
    unsummed: () => void,
): AsyncGenerator<Uint8Array> {
    const { at, machine, said, size } = from;
    const altered = (why: string): Error =>
        sourceChanged.because(`${machine}:${at}`, new Error(why));
    const own = new AbortController();
    const beside = { ...context, signal: AbortSignal.any([context.signal, own.signal]) };
    const asked = async (within: Context, what: string): Promise<Said> =>
        await ran(within, shell, { machine, words: ['sh', '-c', prover, 'sh', at, what] });
    const summing = settled(asked(beside, 'sum'));
    const read = createHash('sha256');
    let count = 0;
    try {
        for await (const part of parted(context, shell, from, altered)) {
            count += part.length;
            read.update(part);
            yield part;
        }
        if (count !== size) {
            throw altered(`${String(count)} of its ${String(size)} bytes were read`);
        }
        const made = await summing;
        if ('error' in made) {
            throw made.error;
        }
        const sum = answered(made.said, altered);
        if (sum === '') {
            unsummed();
        } else if (sum !== read.digest('hex')) {
            throw altered('its bytes are no longer the ones it held');
        }
        if (answered(await asked(context, 'seen'), altered) !== said) {
            throw altered('it was written while it was read');
        }
    } finally {
        own.abort();
    }
}

// value: parts whose failure is told as `refused` says it, but for a file that changed and a machine that was lost.
export async function* told(
    parts: AsyncIterable<Uint8Array>,
    refused: (error: unknown) => Error,
): AsyncGenerator<Uint8Array> {
    try {
        yield* parts;
    } catch (error) {
        const code = failure(error)?.mode.code;
        throw code === unreached.code || code === sourceChanged.code ? error : refused(error);
    }
}
