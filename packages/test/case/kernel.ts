import { join } from 'node:path';

import { packageData } from './own.ts';

// value: one call a kernel case makes: its verb, its arguments by name, the name its answer is kept under, and the
// answer the real kernel gives, if the case says one.
export type Call = Readonly<Record<string, unknown>> & {
    readonly answer?: unknown;
    readonly as?: string;
    readonly verb: string;
};

// value: what a tree of a case holds at a name: a file and its text, a folder and what it holds, a link and what it
// names, or a pipe; a file, a folder or a pipe at its mode when the case says one.
export type Laid =
    | { readonly fifo: true; readonly mode?: number }
    | { readonly file: string; readonly mode?: number }
    | { readonly folder: Readonly<Record<string, Laid>>; readonly mode?: number }
    | { readonly link: string };

// value: one behaviour of the kernel: what it says, the tree it is given, the environment its process runs in when it
// says one, the calls made in order, the branches of the emulated kernel its calls go through on each system when it
// names them, the names the folder holds after them, the names each folder below it named holds, and the text each file
// named holds; and, for a case that starts a shell or a script, the lot it waits for on the real kernel alone.
export type KernelCase = {
    readonly after: readonly string[] | undefined;
    readonly branches: Readonly<Record<KernelSystem, readonly string[]>> | undefined;
    readonly calls: readonly Call[];
    readonly description: string;
    readonly environment: Readonly<Record<string, string>> | undefined;
    readonly folders: Readonly<Record<string, readonly string[]>>;
    readonly path: string;
    readonly realOnly: 'TIER-R' | undefined;
    readonly texts: Readonly<Record<string, string>>;
    readonly tree: Readonly<Record<string, Laid>>;
};

// value: the system an answer is said for, when a case says one answer per system: the two differ there.
export type KernelSystem = 'darwin' | 'linux';

// value: where the kernel cases are in the package's data, one folder per verb, one file per behaviour.
const casesFolder = 'kernel/cases/';

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCall(value: unknown): value is Call {
    return isRecord(value) && typeof value.verb === 'string';
}

function isTree(value: unknown): value is Readonly<Record<string, Laid>> {
    return isRecord(value) && Object.values(value).every(isLaid);
}

function isLaid(value: unknown): value is Laid {
    if (!isRecord(value)) {
        return false;
    }
    const { fifo, file, folder, link, mode } = value;
    return (
        (mode === undefined || typeof mode === 'number') &&
        (typeof file === 'string' || typeof link === 'string' || fifo === true || isTree(folder))
    );
}

function isTexts(value: unknown): value is Readonly<Record<string, string>> {
    return isRecord(value) && Object.values(value).every((each) => typeof each === 'string');
}

function isFolders(value: unknown): value is Readonly<Record<string, readonly string[]>> {
    return (
        isRecord(value) &&
        Object.values(value).every(
            (each) => Array.isArray(each) && each.every((name) => typeof name === 'string'),
        )
    );
}

// value: what a case says a call answers on a system: the answer, or the one said for that system when the case says
// one per system.
export function answerFor(said: unknown, system: KernelSystem): unknown {
    if (isRecord(said) && ('linux' in said || 'darwin' in said)) {
        return said[system];
    }
    return said;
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

// value: the folder a start is given, if any: a name below the case's own folder, joined to it, or the name a case
// writes as `bare-folder`, handed to the kernel as written so that it is the kernel that refuses it.
export function folderGiven(call: Call, root: string): { readonly folder?: string } {
    const { 'bare-folder': bare, folder } = call;
    if (typeof bare === 'string') {
        return { folder: bare };
    }
    if (typeof folder !== 'string') {
        return {};
    }
    const refused = refusedName(folder);
    if (refused !== undefined) {
        throw new Error(refused);
    }
    return { folder: join(root, folder) };
}

function isEnvironment(value: unknown): value is Readonly<Record<string, string>> | undefined {
    return (
        value === undefined ||
        (isRecord(value) && Object.values(value).every((each) => typeof each === 'string'))
    );
}

function malformed(path: string): Error {
    return new Error(
        `${path}: a kernel case says what it proves, the tree it is given and its calls`,
    );
}

function givenOf(given: unknown, path: string) {
    const { environment, tree } = isRecord(given) ? given : {};
    if (!isTree(tree) || !isEnvironment(environment)) {
        throw malformed(path);
    }
    return { environment, tree };
}

function thenOf(then: unknown, path: string) {
    const { folders, names, texts } = isRecord(then) ? then : {};
    if (
        (folders !== undefined && !isFolders(folders)) ||
        (texts !== undefined && !isTexts(texts))
    ) {
        throw malformed(path);
    }
    return {
        after: Array.isArray(names) ? names.map(String) : undefined,
        folders: folders ?? {},
        texts: texts ?? {},
    };
}

function isNames(value: unknown): value is readonly string[] {
    return Array.isArray(value) && value.every((each) => typeof each === 'string');
}

// value: the branches a case names: one list for both systems, or one list per system.
function branchesOf(
    branches: unknown,
    path: string,
): Readonly<Record<KernelSystem, readonly string[]>> | undefined {
    if (branches === undefined) {
        return undefined;
    }
    if (isNames(branches)) {
        return { darwin: branches, linux: branches };
    }
    if (isRecord(branches) && isNames(branches.darwin) && isNames(branches.linux)) {
        return { darwin: branches.darwin, linux: branches.linux };
    }
    throw malformed(path);
}

function read(path: string, text: string): KernelCase {
    const parsed: unknown = Bun.YAML.parse(text);
    const { branches, calls, description, given, then } = isRecord(parsed) ? parsed : {};
    const realOnly = isRecord(parsed) ? parsed['real-only'] : undefined;
    if (
        typeof description !== 'string' ||
        description === '' ||
        !Array.isArray(calls) ||
        !calls.every(isCall) ||
        (realOnly !== undefined && realOnly !== 'TIER-R')
    ) {
        throw malformed(path);
    }
    return {
        branches: branchesOf(branches, path),
        calls,
        description,
        path,
        realOnly,
        ...givenOf(given, path),
        ...thenOf(then, path),
    };
}

// value: the kernel cases of the verbs named, by their verb's folder then their name, each read whole.
export function kernelCases(verbs: readonly string[]): readonly KernelCase[] {
    const { files, path } = packageData();
    return caseVerbs()
        .filter((verb) => verbs.includes(verb))
        .flatMap((verb) =>
            Object.keys(files)
                .filter(
                    (name) =>
                        name.startsWith(`${casesFolder}${verb}/`) && name.endsWith('.case.yaml'),
                )
                .toSorted()
                .map((name) => read(`${path}/${name}`, files[name] ?? '')),
        );
}

// value: every folder of verbs the cases hold, so that a test can say none is left out.
export function caseVerbs(): readonly string[] {
    return [
        ...new Set(
            Object.keys(packageData().files)
                .filter((name) => name.startsWith(casesFolder))
                .map((name) => name.slice(casesFolder.length).split('/')[0] ?? ''),
        ),
    ].toSorted();
}

// invariant: an answer is held to what the case says of it: text and numbers exactly, each word of `words` in a text
// as what it stands for (`$root` the case's folder, `$home` and `$name` the account the system's list of users holds),
// an object by the keys the case names alone, and `{ pidOf: <name> }` as the process `pidOf` says that name is.
export function matches(
    actual: unknown,
    said: unknown,
    words: Readonly<Record<string, string>>,
    pidOf: (name: unknown) => number,
): boolean {
    if (typeof said === 'string') {
        let text = said;
        for (const [word, meant] of Object.entries(words)) {
            text = text.replaceAll(word, meant);
        }
        return actual === text;
    }
    if (Array.isArray(said)) {
        return (
            Array.isArray(actual) &&
            actual.length === said.length &&
            said.every((each, at) => matches(actual[at], each, words, pidOf))
        );
    }
    if (!isRecord(said)) {
        return actual === said || (said === null && actual === undefined);
    }
    if ('pidOf' in said) {
        return actual === pidOf(said.pidOf);
    }
    return (
        isRecord(actual) &&
        Object.entries(said).every(([key, value]) => matches(actual[key], value, words, pidOf))
    );
}
