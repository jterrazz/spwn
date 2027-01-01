import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { badPath, hostFailed } from '../../contract/modes.ts';
import { aFile, mostCopied, noFile, nothingThere, pastBound, shut } from '../domain/copy.ts';
import { remover } from '../domain/leftovers.ts';
import { rights } from '../domain/rights.ts';
import { packer } from '../domain/scripts.ts';
import { forgotten, killed, noted, ran, sumless, summed, words } from './carried.ts';
import type { Load, Reached } from './carried.ts';
import type { Said } from './gateway/guest.ts';
import { judged, misread } from './packed.ts';
import { parted, proving, told } from './proving.ts';
import { tidied } from './tidied.ts';

const decoder = new TextDecoder();

// value: the bytes of an archive, held to the size and the sum its machine said.
async function gathered(
    parts: AsyncIterable<Uint8Array>,
    { size, sum }: { readonly size: number; readonly sum: string },
): Promise<Uint8Array> {
    const whole = new Uint8Array(size);
    let at = 0;
    for await (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    if (at !== size) {
        throw new Error(`${String(at)} of its ${String(size)} bytes were read`);
    }
    if (sum !== sumless && summed(whole) !== sum) {
        throw new Error('its bytes are no longer the ones it held');
    }
    return whole;
}

// value: what the packer says of a machine's file: its size and its bits of permission, and all it said, asked again once
// the file was read.
function described(said: Said): {
    readonly mode: number;
    readonly said: string;
    readonly size: number;
} {
    const line = decoder.decode(said.output);
    const seen = /^(?<size>\d+) (?<mode>[0-7]{3}) \S+$/su.exec(line)?.groups;
    if (seen === undefined) {
        throw new Error('it did not say the size of what it holds');
    }
    const { mode = '', size = '' } = seen;
    return { mode: rights(Number.parseInt(mode, 8)), said: line, size: Number(size) };
}

// value: what the packer says of the archive it made of a folder: its size, its sum, the bits of permission it has, and
// the path of the folder that holds it.
function facts(said: Said): {
    readonly at: string;
    readonly size: number;
    readonly sum: string;
} {
    const made = /^(?<size>\d+) (?<sum>-|[0-9a-f]{64}) [0-7]{3} (?<at>.+)$/su.exec(
        decoder.decode(said.output),
    )?.groups;
    if (made === undefined) {
        throw new Error('it did not say the size of what it holds');
    }
    const { at = '', size = '', sum = '' } = made;
    return { at, size: Number(size), sum };
}

function parsed<T>(read: () => T, refused: (error: unknown) => Error): T {
    try {
        return read();
    } catch (error) {
        throw refused(error);
    }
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
        const at = `${machine}:${path}`;
        const refused = shut(at, said.errors) ?? hostFailed.because(at, words(said));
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
    if (said.exit === aFile) {
        const seen = parsed(() => described(said), refused);
        let made = true;
        const unsummed = (): void => {
            made = false;
        };
        const file = { ...seen, at: path, machine };
        return {
            folder: false,
            mode: seen.mode,
            name,
            parts: () => told(proving(context, reached.shell, file, unsummed), refused),
            size: seen.size,
            summed: () => made,
        };
    }
    const { at: laid, size, sum } = parsed(() => facts(said), refused);
    if (size > mostCopied) {
        const bound = pastBound(`${machine}:${path}`, size);
        throw await tidied(context, reached, { machine }, bound);
    }
    let read: Uint8Array;
    try {
        const archive = { at: `${laid}/archive`, machine, size };
        const parts = parted(context, reached.shell, archive, (why) => new Error(why));
        read = await gathered(parts, { size, sum }).catch((error: unknown) => {
            throw held(error) === undefined ? refused(error) : error;
        });
        const removed = await ran(context, reached.shell, {
            machine,
            words: ['sh', '-c', remover, 'sh', laid],
        });
        if (removed.exit !== 0) {
            throw new Error(`${laid} could not be removed`);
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
