import type { Files, Seen } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Boot, Neighbour } from '../../domain/fresh.ts';
import { absent, nothing } from './said.ts';

// value: the folder of the kept boots of the guests, in the engine's own folder of data, how much of one is read, and
// how many entries of the table one holds at most.
const boots = 'boots';
const bootBound = 64 * 1024;
const entriesAtMost = 256;

const dotted = /^\d{1,3}(?:\.\d{1,3}){3}$/u;
const named = /^[a-z][a-z0-9]*$/u;

function entryOf(raw: unknown): Neighbour | undefined {
    if (typeof raw !== 'object' || raw === null) {
        return undefined;
    }
    const address: unknown = Reflect.get(raw, 'address');
    const expires: unknown = Reflect.get(raw, 'expires');
    if (typeof address !== 'string' || !dotted.test(address)) {
        return undefined;
    }
    if (typeof expires !== 'number' || !Number.isInteger(expires) || expires < 0) {
        return undefined;
    }
    return { address, expires };
}

// invariant: a kept boot is read only when every part of it is what a boot holds: a time that is a whole number, an
// interface named by letters and digits alone, an address kept that is none or of four numbers, and entries each of
// four numbers with a whole time left; anything else is none, never a guess, so no word read back reaches `ping`.
export function bootOf(written: string): Boot | undefined {
    const raw = parsed(written);
    if (raw === undefined) {
        return undefined;
    }
    const at: unknown = Reflect.get(raw, 'at');
    const kept: unknown = Reflect.get(raw, 'kept');
    const onto: unknown = Reflect.get(raw, 'onto');
    const atBoot = entriesOf(Reflect.get(raw, 'atBoot'));
    if (typeof at !== 'number' || !Number.isSafeInteger(at) || at < 0 || atBoot === undefined) {
        return undefined;
    }
    if (typeof onto !== 'string' || !named.test(onto)) {
        return undefined;
    }
    if (typeof kept !== 'string' || (kept !== '' && !dotted.test(kept))) {
        return undefined;
    }
    return { at, atBoot, kept, onto };
}

function parsed(written: string): object | undefined {
    try {
        const raw: unknown = JSON.parse(written);
        return typeof raw === 'object' && raw !== null ? raw : undefined;
    } catch {
        return undefined;
    }
}

function entriesOf(raw: unknown): readonly Neighbour[] | undefined {
    if (!Array.isArray(raw) || raw.length > entriesAtMost) {
        return undefined;
    }
    const entries = raw.map((one: unknown) => entryOf(one));
    return entries.every((one): one is Neighbour => one !== undefined) ? entries : undefined;
}

async function seenOf(context: Context, files: Files, name: string): Promise<Seen> {
    try {
        const read = await files.read(context, name, bootBound);
        return read.seen;
    } catch (error) {
        if (absent(error)) {
            return nothing;
        }
        throw error;
    }
}

// invariant: a guest's boot is kept in a file of its own under `boots/` of the engine's folder of data, closed to
// others (0600), replaced whole; none removes that file. With no folder of data, nothing is kept.
export async function keptIn(
    context: Context,
    files: Files | undefined,
    name: string,
    boot: Boot | undefined,
): Promise<void> {
    if (files === undefined) {
        return;
    }
    const file = `${boots}/${name}`;
    await files.make(context, boots);
    const seen = await seenOf(context, files, file);
    if (boot === undefined) {
        if (seen.there) {
            await files.remove(context, file, seen);
        }
        return;
    }
    const data = new TextEncoder().encode(JSON.stringify(boot));
    await files.write(context, file, { data, mode: 0o600, seen });
}

// value: the boot kept of a guest; none with no folder of data, no file, or a file that holds no boot.
export async function recalledIn(
    context: Context,
    files: Files | undefined,
    name: string,
): Promise<Boot | undefined> {
    if (files === undefined) {
        return undefined;
    }
    try {
        const read = await files.read(context, `${boots}/${name}`, bootBound);
        return bootOf(new TextDecoder().decode(read.bytes));
    } catch (error) {
        if (absent(error)) {
            return undefined;
        }
        throw error;
    }
}
