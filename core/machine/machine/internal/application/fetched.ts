import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badPath, hostFailed } from '../../contract/modes.ts';
import { aFile, chunk, mostCopied, noFile, nothingThere } from '../domain/copy.ts';
import { rights } from '../domain/rights.ts';
import { packer, reader } from '../domain/scripts.ts';
import { proved, ran, words } from './carried.ts';
import type { Load } from './carried.ts';
import type { Said, Shell } from './gateway/guest.ts';
import { judged } from './packed.ts';

const decoder = new TextDecoder();

// value: a file of a machine read in parts of 512 KiB, up to the size it was said to hold.
async function* parted(
    context: Context,
    shell: Shell,
    { at, machine, size }: { readonly at: string; readonly machine: string; readonly size: number },
): AsyncGenerator<Uint8Array> {
    let left = size;
    for (let part = 0; left > 0; part += 1) {
        const said = await ran(context, shell, {
            machine,
            words: ['sh', '-c', reader, 'sh', at, String(part)],
        });
        if (said.exit === noFile) {
            throw new Error(nothingThere);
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
// archive it made of a folder.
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

// value: what a machine's path holds: a file by its parts, read while the shell stays open; a folder through the
// archive a script made of it in the machine, read whole, taken away once read, and judged.
export async function fetched(
    context: Context,
    shell: Shell,
    from: { readonly machine: string; readonly path: string },
    name: string,
): Promise<Load> {
    const { machine, path } = from;
    const said = await ran(context, shell, { machine, words: ['sh', '-c', packer, 'sh', path] });
    if (said.exit === noFile) {
        throw badPath.of(`${machine}:${path}: ${nothingThere}`);
    }
    const refused = (error: unknown): Error => hostFailed.because(`${machine}:${path}`, error);
    if (said.exit !== 0 && said.exit !== aFile) {
        throw refused(words(said));
    }
    let told: ReturnType<typeof facts>;
    try {
        told = facts(said);
    } catch (error) {
        throw refused(error);
    }
    const { mode, size, sum } = told;
    const at = said.exit === aFile ? path : told.at;
    const parts = (): AsyncIterable<Uint8Array> =>
        proved(
            { mode, parts: () => parted(context, shell, { at, machine, size }), size, sum },
            refused,
        );
    const bounded = (): void => {
        if (size > mostCopied) {
            throw badPath.of(`${machine}:${path}: past ${String(mostCopied / 1024 / 1024)} MB`);
        }
    };
    if (said.exit === aFile) {
        bounded();
        return { folder: false, mode, name, parts, size, sum };
    }
    let read: Uint8Array;
    try {
        bounded();
        read = await gathered(parts(), size);
    } finally {
        await ran(context, shell, { machine, words: ['rm', '-f', '--', at] });
    }
    try {
        return judged(name, read);
    } catch (error) {
        throw badPath.because(`${machine}:${path}`, error);
    }
}
