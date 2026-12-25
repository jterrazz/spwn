import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sourceChanged } from '../../contract/big.ts';
import { badPath, hostFailed } from '../../contract/modes.ts';
import { aFile, chunk, mostCopied, noFile, nothingThere, pastBound } from '../domain/copy.ts';
import { remover } from '../domain/leftovers.ts';
import { rights } from '../domain/rights.ts';
import { packer, reader } from '../domain/scripts.ts';
import { forgotten, killed, noted, proved, ran, sumless, words } from './carried.ts';
import type { Load, Reached } from './carried.ts';
import type { Said, Shell } from './gateway/guest.ts';
import { judged, misread } from './packed.ts';
import { tidied } from './tidied.ts';

const decoder = new TextDecoder();

// value: a file of a machine read in parts of 512 KiB, up to the size it was said to hold.
async function* parted(
    context: Context,
    shell: Shell,
    from: { readonly at: string; readonly machine: string; readonly size: number },
    altered: (error: unknown) => Error,
): AsyncGenerator<Uint8Array> {
    const { at, machine, size } = from;
    let left = size;
    for (let part = 0; left > 0; part += 1) {
        const said = await ran(context, shell, {
            machine,
            words: ['sh', '-c', reader, 'sh', at, String(part)],
        });
        if (said.exit === noFile) {
            throw altered(new Error(nothingThere));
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

async function gathered(parts: AsyncIterable<Uint8Array>, size: number): Promise<Uint8Array> {
    const whole = new Uint8Array(size);
    let at = 0;
    for await (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

// value: what the packer says of a machine's file: its size, its sum, its bits of permission, and the path of the
// folder that holds the archive it made of a folder.
function facts(said: Said): {
    readonly at: string;
    readonly mode: number;
    readonly size: number;
    readonly sum: string;
} {
    const told = /^(?<size>\d+) (?<sum>-|[0-9a-f]{64}) (?<mode>[0-7]{3})(?: (?<at>.+))?$/su.exec(
        decoder.decode(said.output),
    )?.groups;
    if (told === undefined) {
        throw new Error('it did not say the size of what it holds');
    }
    const { at = '', mode = '', size = '', sum = '' } = told;
    return { at, mode: rights(Number.parseInt(mode, 8)), size: Number(size), sum };
}

// value: what the packer answers of a path; one cut or killed leaves no archive behind it, or says that it may.
async function asked(
    context: Context,
    reached: Reached,
    { machine, path }: { readonly machine: string; readonly path: string },
): Promise<Said> {
    const { mark } = reached;
    let said: Said;
    try {
        said = await ran(context, reached.shell, {
            machine,
            words: [
                'sh',
                '-c',
                packer,
                'sh',
                path,
                mark.id,
                mark.ended.join(' '),
                mark.others.join(' '),
            ],
        });
    } catch (error) {
        throw await tidied(context, reached, { machine }, error);
    }
    if (said.exit !== 0) {
        await forgotten(context, mark, said);
    }
    if (said.exit === noFile) {
        const missing = badPath.of(`${machine}:${path}: ${nothingThere}`);
        const notes = noted(said).join('; ');
        throw notes === '' ? missing : missing.adding(notes);
    }
    if (said.exit !== 0 && said.exit !== aFile) {
        const refused = hostFailed.because(`${machine}:${path}`, words(said));
        throw killed(said) ? await tidied(context, reached, { machine }, refused) : refused;
    }
    return said;
}

// value: what a machine's path holds: a file by its parts, read while the shell stays open; a folder through the
// archive a script made of it in the machine, read whole, taken away once read or cut, and judged.
export async function fetched(
    context: Context,
    reached: Reached,
    from: { readonly machine: string; readonly path: string },
    name: string,
): Promise<Load> {
    const { machine, path } = from;
    const said = await asked(context, reached, from);
    const refused = (error: unknown): Error => hostFailed.because(`${machine}:${path}`, error);
    let told: ReturnType<typeof facts>;
    try {
        told = facts(said);
    } catch (error) {
        throw refused(error);
    }
    const { mode, size, sum } = told;
    const at = said.exit === aFile ? path : `${told.at}/archive`;
    const altered =
        said.exit === aFile
            ? (error: unknown): Error => sourceChanged.because(`${machine}:${path}`, error)
            : refused;
    const parts = (): AsyncIterable<Uint8Array> =>
        proved(
            {
                mode,
                parts: () => parted(context, reached.shell, { at, machine, size }, altered),
                size,
                sum,
            },
            refused,
            altered,
        );
    if (said.exit === aFile) {
        return { folder: false, mode, name, parts, size, sum };
    }
    if (size > mostCopied) {
        const bound = pastBound(`${machine}:${path}`, size);
        throw await tidied(context, reached, { machine }, bound);
    }
    let read: Uint8Array;
    try {
        read = await gathered(parts(), size);
        const removed = await ran(context, reached.shell, {
            machine,
            words: ['sh', '-c', remover, 'sh', told.at],
        });
        if (removed.exit !== 0) {
            throw new Error(`${told.at} could not be removed`);
        }
        await reached.mark.gone(context);
    } catch (error) {
        throw await tidied(context, reached, { machine }, error);
    }
    try {
        return { ...judged(name, read, sum !== sumless), notes: noted(said) };
    } catch (error) {
        throw misread(`${machine}:${path}`, error);
    }
}
