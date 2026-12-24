import type { Context } from '../../../../kernel/confirmation/context.ts';
import { exists, hostFailed } from '../../contract/modes.ts';
import { landed, taken } from '../domain/copy.ts';
import { writer } from '../domain/scripts.ts';
import { forgotten, killed, noted, ran, summed, words } from './carried.ts';
import type { Load, Reached } from './carried.ts';
import type { Said } from './gateway/guest.ts';
import { tidied } from './tidied.ts';

const decoder = new TextDecoder();

// value: what the writer is handed of what it writes: its kind, its size, its sum and its bits of permission.
function facts(carried: Load): readonly string[] {
    const mode = carried.mode.toString(8).padStart(3, '0');
    return carried.folder
        ? ['folder', String(carried.bytes.length), summed(carried.bytes), mode]
        : ['file', String(carried.size), carried.sum, mode];
}

// value: a file or a folder written in a machine through its shell: where it landed, and what is said of it beside.
// invariant: one cut on its way leaves nothing beside the name, or says what may remain there.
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
        said = await ran(context, reached.shell, {
            input: carried.folder ? carried.bytes : carried.parts(),
            machine,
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
        throw await tidied(context, reached, to, error);
    }
    await forgotten(context, mark, said);
    if (said.exit === taken) {
        const there = exists.of(landed(machine, decoder.decode(said.output)));
        const notes = noted(said).join('; ');
        throw notes === '' ? there : there.adding(notes);
    }
    if (said.exit !== 0) {
        const refused = hostFailed.because(machine, words(said));
        throw killed(said) ? await tidied(context, reached, to, refused) : refused;
    }
    return { destination: landed(machine, decoder.decode(said.output)), notes: noted(said) };
}
