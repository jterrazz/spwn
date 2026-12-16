import { byBytes, items, keys, marshal } from '../../../../kernel/call/json.ts';
import type { Given, Step } from '../../contract/documents.ts';
import { libraryName } from '../../contract/machinefile.ts';
import { badExtends, badFile, badPhase, unknownKey, waitsOnItself } from '../../contract/modes.ts';
import { besideOf } from './beside.ts';
import { alike, byLeaves, mergedByLeaves } from './leaves.ts';
import type { Chain, Names } from './leaves.ts';

function sorted(names: Iterable<string>): string[] {
    return [...names].toSorted(byBytes);
}

// invariant: a file is planned whole or not at all: one key nothing owns refuses it, by the name of that key, before
// any owner is asked. The keys are planned in the order of their names, so a plan reads the same twice.
export function ordered(declared: readonly string[], owned: readonly string[]): readonly string[] {
    const names = sorted(declared);
    const stranger = names.find((key) => !owned.includes(key));
    if (stranger !== undefined) {
        throw unknownKey.of(stranger);
    }
    return names;
}

// invariant: a key is planned after every key it waits on that the plan holds, and otherwise in the order of the
// names, so a plan still reads the same twice; keys that wait on each other, through any number of others, are
// refused by the loop they make, before any owner is asked.
export function waiting(
    names: readonly string[],
    waits: ReadonlyMap<string, readonly string[]>,
): readonly string[] {
    const planned: string[] = [];
    const state = new Map<string, 'done' | 'open'>();
    const visit = (name: string, path: readonly string[]): void => {
        if (state.get(name) === 'open') {
            throw waitsOnItself.of([...path.slice(path.indexOf(name)), name].join(' -> '));
        }
        if (state.get(name) === 'done') {
            return;
        }
        state.set(name, 'open');
        for (const waited of sorted(waits.get(name) ?? [])) {
            if (names.includes(waited)) {
                visit(waited, [...path, name]);
            }
        }
        state.set(name, 'done');
        planned.push(name);
    };
    for (const name of sorted(names)) {
        visit(name, []);
    }
    return planned;
}

// value: the word of a file that names the files it extends, by their paths in the project; the brick's own, never a
// key, and the most files a line of them may hold, and a chain may read.
export const extendsWord = 'extends';
const deepest = 8;
const most = 32;

// value: what a file declares, each key by its document as JSON.
export type Declared = ReadonlyMap<string, string>;

type Read = (file: string) => Promise<Declared>;

// invariant: `extends` names one file or a list of them, by their paths; any other document under it refuses the file.
function extending(file: string, read: Declared): readonly [Declared, readonly string[]] {
    const own = new Map(read);
    const raw = own.get(extendsWord);
    own.delete(extendsWord);
    if (raw === undefined) {
        return [own, []];
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'string' && parsed !== '') {
        return [own, [parsed]];
    }
    if (parsed === null) {
        return [own, []];
    }
    const many = Array.isArray(parsed) ? (parsed as readonly unknown[]) : undefined;
    if (many === undefined || many.some((one) => typeof one !== 'string' || one === '')) {
        throw badFile.of(
            `${file}: extends names a file of the project, or a list of them, by their paths`,
        );
    }
    return [own, many.map(String)];
}

// invariant: a file of a shared source, `@<source>/<name>`, extends names of the Library alone, and a bare name it
// gives names a file of its own source: a path, or the owner's own Library, would be his files read on a word the
// source wrote, so a path refuses the chain by that file before its parents are read, and `base` is `@<source>/base`.
function shared(file: string, parents: readonly string[]): readonly string[] {
    if (!file.startsWith('@')) {
        return parents;
    }
    const path = parents.find((parent) => !libraryName(parent));
    if (path !== undefined) {
        throw badExtends.of(
            `${file}: a file of a shared source extends names of the Library alone, and ${path} is a path of the project`,
        );
    }
    const source = file.slice(0, file.indexOf('/') + 1);
    return parents.map((parent) => (parent.startsWith('@') ? parent : `${source}${parent}`));
}

class Resolver {
    readonly #read: Read;
    readonly #leafed: Names;
    readonly #done = new Map<string, ReadonlyMap<string, Given> | undefined>();
    readonly #below = new Map<string, readonly string[]>();

    constructor(read: Read, leafed: Names) {
        this.#read = read;
        this.#leafed = leafed;
    }

    async walk(file: string, path: readonly string[]): Promise<ReadonlyMap<string, Given>> {
        const at = path.indexOf(file);
        if (at !== -1) {
            throw badExtends.of(`a loop: ${[...path.slice(at), file].join(' -> ')}`);
        }
        const kept = this.#done.get(file);
        if (kept !== undefined) {
            return kept;
        }
        if (path.length >= deepest) {
            throw badExtends.of(`${file}: a line deeper than ${String(deepest)} files`);
        }
        if (this.#done.size >= most) {
            throw badExtends.of(`${file}: a chain of more than ${String(most)} files`);
        }
        const [own, named] = extending(file, await this.#read(file));
        const parents = besideOf(file, shared(file, named));
        this.#done.set(file, undefined);
        const given = await this.#inherited(file, parents, path);
        const resolved = new Map<string, Given>();
        for (const key of sorted(given.keys())) {
            resolved.set(key, this.#merged(key, given.get(key) ?? []));
        }
        for (const [key, document] of own) {
            resolved.set(key, byLeaves(this.#leafed, resolved, key, { document, file }));
        }
        this.#done.set(file, resolved);
        return resolved;
    }

    async #inherited(
        file: string,
        parents: readonly string[],
        path: readonly string[],
    ): Promise<ReadonlyMap<string, readonly Given[]>> {
        const given = new Map<string, Given[]>();
        for (const parent of parents) {
            const inherited = await this.walk(parent, [...path, file]);
            this.#below.set(file, [
                ...(this.#below.get(file) ?? []),
                parent,
                ...(this.#below.get(parent) ?? []),
            ]);
            for (const [key, one] of inherited) {
                given.set(key, [...(given.get(key) ?? []), one]);
            }
        }
        return given;
    }

    // invariant: a key read by its leaves is merged by them from every candidate, each leaf judged by the file that
    // gave it, never by the file a candidate's whole document is said to come from. Any other key, or one whose
    // document is no map: of what parents give it, what a file below another one gives is left out, the same file's
    // counts once, and what is left gives it alike or is refused.
    #merged(key: string, candidates: readonly Given[]): Given {
        const over = (file: string, other: string): boolean =>
            (this.#below.get(file) ?? []).includes(other);
        const leafed = this.#leafed.has(key) ? mergedByLeaves(key, candidates, over) : undefined;
        if (leafed !== undefined) {
            return leafed;
        }
        const kept: Given[] = [];
        for (const one of candidates) {
            const lower = candidates.some((other) => over(other.file, one.file));
            if (!lower && !kept.some((k) => k.file === one.file)) {
                kept.push(one);
            }
        }
        return alike(key, kept);
    }
}

// invariant: a key of a chain is the file's own when it holds it; else the one its parents give, a parent that extends
// another giving it over that other; two parents neither of which extends the other give it alike or the chain is
// refused, by both their names; a key read by its leaves (`leafed`) is given leaf by leaf, and two parents give its
// leaves together, each leaf from the file nearest it, a leaf two files neither extending the other give differently
// refused by both their names. A file is read once however many extend it; a loop, a line deeper than eight files or
// a chain of more than thirty-two is refused, giving nothing.

export async function resolve(file: string, read: Read, leafed: Names): Promise<Chain> {
    return await new Resolver(read, leafed).walk(file, []);
}

// value: the parts of a machine's life a plan reads, in the order a machine lives them; the last is the one read
// when none is named.
const phases = new Set(['image', 'boot', 'apply']);
const lastPhase = 'apply';

// invariant: a phase named is one of the three, and none named is apply.
export function phaseOf(named: string): string {
    if (named === '') {
        return lastPhase;
    }
    if (!phases.has(named)) {
        throw badPhase.of(named);
    }
    return named;
}

// value: an entry of a list read for a name: the name itself, said whole, or a mapping of that one name, said by its
// value.
function entryNamed(entry: string, name: string): string | undefined {
    const parsed: unknown = JSON.parse(entry);
    if (typeof parsed === 'string') {
        return parsed === name ? entry : undefined;
    }
    const one = keys(entry);
    return one?.length === 1 && one[0]?.key === name ? one[0].raw : undefined;
}

// invariant: a path below a key is read in the document as it is written, one name at a time: in a mapping, the value
// of that name; in a list, the entry that is that name itself, or the entry that is a mapping of that one name, its
// value. Whatever the path reaches is said whole, with everything under it; a name the document does not hold there is
// no value, never an error.
export function under(document: string, path: string): string | undefined {
    let reached: string | undefined = document;
    for (const name of path.split('.')) {
        if (reached === undefined) {
            return undefined;
        }
        const mapping = keys(reached);
        if (mapping !== undefined) {
            reached = mapping.findLast((one) => one.key === name)?.raw;
            continue;
        }
        const list: readonly string[] = items(reached) ?? [];
        reached = list.map((entry) => entryNamed(entry, name)).find((one) => one !== undefined);
    }
    return reached;
}

// invariant: a key that names no phase is planned in apply. Go's `In`, named `inPhase` here since `in` is a word of the
// language.

export function inPhase(phase: string | undefined, part: string): boolean {
    return (phase ?? lastPhase) === part;
}

// invariant: what a removal may take back is what the record lists and the wanted document does not, each item once,
// in the order of their names.

export function gone(recorded: readonly string[], wanted: readonly string[]): readonly string[] {
    return sorted(new Set(recorded.filter((item) => !wanted.includes(item))));
}

// value: a step as the digest sums it: its command stays a list of words, so no two argvs share one line.
export type Sum = {
    readonly key: string;
    readonly does: string;
    readonly run: readonly string[];
    readonly root?: boolean;
    readonly removes?: boolean;
};

// invariant: the digest names one plan: the machine, whether it is a plan or an update, the file and every step in its
// order, each by its key, its words, its command as a list of words and whether it runs as root. Two plans that differ
// in any of them never share it, and the same plan read twice gives it twice. These are the bytes it is the sum of.
// Each shared source the chain read is summed by its commit, so a plan shown at one commit never runs at another.

export function digested(
    plan: { readonly machine: string; readonly file: string; readonly what: 'plan' | 'update' },
    steps: readonly Sum[],
    sources: readonly { readonly source: string; readonly commit: string }[] = [],
): string {
    const { machine, file, what } = plan;
    return marshal({ machine, file, what, steps, ...(sources.length > 0 ? { sources } : {}) });
}

// invariant: a plan is told in one line, each step in its order by its key, its words and its exact command, an admin
// step and a step that takes back marked so; a plan with no step says it does nothing.
export function told(steps: readonly Step[]): string {
    if (steps.length === 0) {
        return 'nothing to do';
    }
    return steps
        .map((step) => {
            const run = step.root === true ? `as root: ${step.run}` : step.run;
            const key = step.removes === true ? `${step.key}, taken back` : step.key;
            return `${key}: ${step.does} (${run})`;
        })
        .join('; ');
}
