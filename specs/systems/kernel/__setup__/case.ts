import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: one call a kernel case makes: its verb, its arguments by name, the name its answer is kept under, and the
// answer the real kernel gives, if the case says one.
export type Call = Readonly<Record<string, unknown>> & {
    readonly answer?: Readonly<Record<string, unknown>>;
    readonly as?: string;
    readonly verb: string;
};

// value: what a tree of a case holds at a name: a file and its text, a folder and what it holds, or a link and what it
// names.
export type Laid =
    | { readonly file: string }
    | { readonly folder: Readonly<Record<string, Laid>> }
    | { readonly link: string };

// value: one behaviour of the kernel: what it says, the tree it is given, the calls made in order, and the names the
// folder holds after them.
export type KernelCase = {
    readonly calls: readonly Call[];
    readonly description: string;
    readonly given: { readonly tree: Readonly<Record<string, Laid>> };
    readonly path: string;
    readonly then?: { readonly names: readonly string[] };
};

// value: the folder of the kernel cases, one folder per verb, one file per behaviour.
export const casesFolder = join(import.meta.dir, '..', 'cases');

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// invariant: a name a case hands to the real kernel is one below the case's own folder: one from the root, or one
// that climbs with `..`, is refused before any kernel sees it, so a temporary folder is the whole world of a run.
export function refusedName(name: string): string | undefined {
    if (name.startsWith('/')) {
        return `${name}: a name from the root, refused before the kernel`;
    }
    if (name.split('/').includes('..')) {
        return `${name}: a name that climbs, refused before the kernel`;
    }
    return undefined;
}

function read(path: string): KernelCase {
    const parsed: unknown = Bun.YAML.parse(readFileSync(path, 'utf8'));
    if (!isRecord(parsed) || !Array.isArray(parsed.calls) || !isRecord(parsed.given)) {
        throw new Error(`${path}: a kernel case holds a description, given and calls`);
    }
    const description = typeof parsed.description === 'string' ? parsed.description : '';
    if (description === '') {
        throw new Error(`${path}: a kernel case says what it proves in its description`);
    }
    return { ...(parsed as unknown as KernelCase), description, path };
}

// value: every kernel case, by its verb's folder then its name, each read whole.
export function kernelCases(): readonly KernelCase[] {
    return readdirSync(casesFolder)
        .toSorted()
        .flatMap((verb) =>
            readdirSync(join(casesFolder, verb))
                .filter((name) => name.endsWith('.case.yaml'))
                .toSorted()
                .map((name) => read(join(casesFolder, verb, name))),
        );
}
