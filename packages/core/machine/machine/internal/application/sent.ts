import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { cancelledCopy, unknownCopy } from '../../contract/cancelled.ts';
import { exists, hostFailed } from '../../contract/modes.ts';
import { crowded, filled, landed, pastRoom, shut, taken } from '../domain/copy.ts';
import { writer } from '../domain/scripts.ts';
import { forgotten, killed, noted, words } from './carried.ts';
import type { Load, Reached } from './carried.ts';
import type { Said } from './gateway/guest.ts';
import { halting, sliced } from './halted.ts';
import { is } from './packed.ts';
import { tidied } from './tidied.ts';

const decoder = new TextDecoder();

// value: a write that ended with what was there moved, and says where it is: never told as one that touched nothing.
const moved = /^what was at .+ is now /mu;

// value: why a write that ended refused, by what the machine said of it: no room before the first byte, a disk that
// filled on the way, a path its user may not open, or its own words.
function why(machine: string, path: string, said: Said): FailureError {
    const [wanted = '', free = '', ...at] = decoder.decode(said.output).split(' ');
    if (said.exit === crowded) {
        return pastRoom(landed(machine, at.join(' ')), Number(wanted), Number(free));
    }
    const named = `${machine}:${path}`;
    const known = moved.test(said.errors)
        ? undefined
        : (filled(named, said.errors) ?? shut(named, said.errors));
    return known ?? hostFailed.because(machine, words(said));
}

// value: what the writer is handed of what it writes: its kind, its size and its bits of permission.
function facts(carried: Load): readonly string[] {
    const mode = carried.mode.toString(8).padStart(3, '0');
    return carried.folder
        ? ['folder', String(carried.bytes.length), mode]
        : ['file', String(carried.size), mode];
}

// invariant: what the writer reads: the bytes, then the letters of their sum, made as they go, so nothing is read twice
// nor waited for. Bytes that fail or are cut on their way have no sum after them, and the writer takes none without it.
async function* signed(carried: Load): AsyncGenerator<Uint8Array> {
    const sum = createHash('sha256');
    for await (const part of carried.folder ? sliced(carried.bytes) : carried.parts()) {
        sum.update(part);
        yield part;
    }
    yield new TextEncoder().encode(sum.digest('hex'));
}

// value: why a write that ended refused: something held the name, the copy was cancelled before it took it, or what the
// machine said; one killed there is tidied after.
async function refusal(
    context: Context,
    reached: Reached,
    to: { readonly machine: string; readonly path: string },
    said: Said,
): Promise<unknown> {
    const { machine } = to;
    const stopped = context.signal.aborted && !moved.test(said.errors);
    const notes = noted(said).join('; ');
    if (said.exit === taken && !stopped) {
        const there = exists.of(landed(machine, decoder.decode(said.output)));
        return notes === '' ? there : there.adding(notes);
    }
    const refused = stopped ? cancelledCopy.of(notes) : why(machine, to.path, said);
    return killed(said) ? await tidied(context, reached, to, refused) : refused;
}

// value: a file or a folder written in a machine through its shell: where it landed, and what is said of it beside.
// invariant: one cut on its way leaves nothing beside the name, or says what may remain there; one cancelled is told by
// what its machine answers, as cancelled or, once it had taken the name, as done.
export async function sent(
    context: Context,
    reached: Reached,
    to: { readonly machine: string; readonly path: string },
    { carried, overwrite }: { readonly carried: Load; readonly overwrite: boolean },
): Promise<{ readonly destination: string; readonly notes: readonly string[] }> {
    const { machine, path } = to;
    const { mark } = reached;
    const keep = overwrite ? 'replace' : 'keep';
    let said: Said;
    try {
        said = await halting(context, reached, to, {
            input: signed(carried),
            words: [
                'sh',
                '-c',
                writer,
                'sh',
                path,
                carried.name,
                keep,
                ...facts(carried),
                mark.id,
                mark.ended.join(' '),
                mark.others.join(' '),
            ],
        });
    } catch (error) {
        const told = is(error, cancelledCopy) || is(error, unknownCopy);
        throw told ? error : await tidied(context, reached, to, error);
    }
    await forgotten(context, mark, said);
    if (said.exit !== 0) {
        throw await refusal(context, reached, to, said);
    }
    return { destination: landed(machine, decoder.decode(said.output)), notes: noted(said) };
}
