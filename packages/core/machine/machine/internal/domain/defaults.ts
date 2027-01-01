import { badSize, noImage } from '../../contract/modes.ts';
import { gigabytes, InvalidQuantityError, megabytes } from './machine.ts';
import type { Size } from './machine.ts';

// value: the keys of a Machinefile a machine made from it reads once, at its create: the image it is
// made from, and the size it starts with.
export const imageKey = 'image';
export const sizeKey = 'size';

// value: what a Machinefile gives a create as its defaults, each as the flag of `machines create` would say it, empty
// when the file says none.
export type Defaults = {
    readonly image: string;
    readonly cpus: string;
    readonly memory: string;
    readonly disk: string;
};

function parsed(raw: string | undefined): unknown {
    return raw === undefined || raw === '' || raw === 'null' ? undefined : JSON.parse(raw);
}

// invariant: the image a Machinefile names is a Library name of an image, `'@spwn/ubuntu-24.04'`, or the bare name
// of one of the owner's; the machine is made from the image named after its whole last word, as `images build` names
// the image it builds from that file. Anything else is no image.
export function imageOf(raw: string | undefined): string {
    const written = parsed(raw);
    if (written === undefined) {
        return '';
    }
    if (typeof written !== 'string' || written === '') {
        throw noImage.of(JSON.stringify(written));
    }
    const last = written.slice(written.lastIndexOf('/') + 1);
    if (last === '' || (written.includes('/') && !written.startsWith('@'))) {
        throw noImage.of(written);
    }
    return last;
}

// value: a count of processors as Go's `strconv.Atoi` reads it: digits with a sign before them at most, within an int.
function atoi(raw: string): number | undefined {
    return /^[+-]?[0-9]+$/u.test(raw) && Number.isSafeInteger(Number(raw))
        ? Number(raw)
        : undefined;
}

// invariant: a size is read before anything is asked of the host, so a size that does not read changes nothing.
export function sized(cpus: string, memory: string, given: string): Size {
    const processors = cpus === '' ? 0 : atoi(cpus);
    if (processors === undefined || (cpus !== '' && processors < 1)) {
        throw new InvalidQuantityError(cpus, 'cpus');
    }
    return { cpus: processors, disk: gigabytes(given), memory: megabytes(memory) };
}

// value: more processors than any Mac has, so than any machine on one can be given.
const mostCpus = 128;

// invariant: a size that no Mac could give a machine is refused before one is made from it.
export function possible({ cpus }: Size): void {
    if (cpus > mostCpus) {
        throw new InvalidQuantityError(
            `size.cpus: ${String(cpus)}, more than the ${String(mostCpus)} no Mac goes past`,
            'cpus',
        );
    }
}

// invariant: the size a Machinefile gives is a map of `cpus`, a whole number, and `memory` and `disk`, each a size as
// the flags take it, `42G`; any of the three may be left out, and any other key or value is a bad size.
// How much each asks is read at the create, once the flags have won, so a flag still replaces a default no machine could
// have.
export function sizeOf(raw: string | undefined): Omit<Defaults, 'image'> {
    const written = parsed(raw);
    if (written === undefined) {
        return { cpus: '', disk: '', memory: '' };
    }
    if (typeof written !== 'object' || written === null || Array.isArray(written)) {
        throw badSize.of(JSON.stringify(written));
    }
    const said = new Map(Object.entries(written));
    const stray = [...said.keys()].find((key) => !['cpus', 'disk', 'memory'].includes(key));
    if (stray !== undefined) {
        throw badSize.of(`size.${stray}: a size holds cpus, memory and disk alone`);
    }
    const text = (key: string): string => {
        const value: unknown = said.get(key);
        if (value === undefined) {
            return '';
        }
        if (key === 'cpus') {
            if (typeof value !== 'number' || !Number.isInteger(value)) {
                throw new InvalidQuantityError(`size.cpus: ${JSON.stringify(value)}`, 'cpus');
            }
            return value.toString();
        }
        if (typeof value === 'string') {
            return value;
        }
        throw badSize.of(`size.${key}: ${JSON.stringify(value)}`);
    };
    return { cpus: text('cpus'), disk: text('disk'), memory: text('memory') };
}

// value: the defaults the keys of a resolved Machinefile give a create.
export function defaultsOf(declared: ReadonlyMap<string, string>): Defaults {
    return { image: imageOf(declared.get(imageKey)), ...sizeOf(declared.get(sizeKey)) };
}

function or(typed: string | undefined, kept: string): string {
    return typed === undefined || typed === '' ? kept : typed;
}

// invariant: a flag typed at the create wins over the file's default, key by key; one left out takes the default.
export function overridden<Given extends Omit<Defaults, 'image'> & { readonly image?: string }>(
    given: Given,
    defaults: Defaults,
): Given {
    return {
        ...given,
        cpus: or(given.cpus, defaults.cpus),
        disk: or(given.disk, defaults.disk),
        image: or(given.image, defaults.image),
        memory: or(given.memory, defaults.memory),
    };
}
