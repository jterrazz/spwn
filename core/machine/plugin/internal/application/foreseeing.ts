import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { Provider } from '../../contract/provider.ts';
import { entries, fits, way } from '../domain/method.ts';
import type { System } from '../domain/method.ts';
import { named } from '../domain/places.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import { managed } from '../domain/steps.ts';
import type { Lists } from './archive.ts';
import type { Library } from './gateway/gateway.ts';
import { signProbe } from './held.ts';
import { globallyKept } from './later.ts';
import type { Chosen } from './reading.ts';
import type { Reads, Together, Words } from './reads.ts';

export { readsOf } from './reads.ts';

// value: how many questions a plan asks a machine at once, of a manager that answers one name at a time.
const atOnce = 4;

type Answer = readonly [Words, Ran];

// value: what asks each probe of a list in one run and prints the status of each on its own line: the kind of the
// probe, then its path or its command.
export const probing = [
    'while [ "$#" -gt 1 ]; do',
    'case $1 in',
    'home) test -e "$HOME/$2" ;;',
    'path) test -e "$2" ;;',
    '*) command -v "$2" >/dev/null 2>&1 ;;',
    'esac',
    'echo "$?"',
    'shift 2',
    'done',
].join('\n');

// value: a probe as `signProbe` words it, by its kind and what it looks for.
function kindOf(words: Words): readonly [kind: string, looked: string] {
    const looked = words.at(-1) ?? '';
    if (words[0] === 'test') {
        return ['path', looked];
    }
    return [words[2]?.startsWith('test ') === true ? 'home' : 'command', looked];
}

// value: whether a status is an answer: a shell says 127 of a command it does not find.
function clear(words: Words, status: string): boolean {
    return status === '0' || status === '1' || (status === '127' && kindOf(words)[0] === 'command');
}

// invariant: an answer of several probes counts only when it is whole, one status a line for each; a probe whose status
// is unclear is left out, and asked alone.
const probed: Together = async (context, machine, open) => {
    const ran = await machine.run(context, '/bin/sh', '-c', probing, 'sh', ...open.flatMap(kindOf));
    const said = ran.output.split('\n').slice(0, -1);
    if (ran.exit !== 0 || said.length !== open.length) {
        return [];
    }
    return open.flatMap((words, at): readonly Answer[] => {
        const status = said[at] ?? '';
        return clear(words, status) ? [[words, { exit: Number(status), output: '' }]] : [];
    });
};

// value: every manifest of the plugins named and of what they require, as the Library gives them; one it cannot give
// is left to its own read, which refuses.
async function closure(
    context: Context,
    library: Library,
    wanted: readonly string[],
): Promise<readonly Manifest[]> {
    const found = new Map<string, Manifest | undefined>();
    const waiting = [...wanted];
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
        if (!found.has(next)) {
            const [manifest] = await library.plugin(context, next).catch(() => [undefined]);
            found.set(next, manifest);
            waiting.push(...(manifest?.requires ?? []));
        }
    }
    return [...found.values()].filter((one) => one !== undefined);
}

// value: what a plan of the plugins named may ask of what the machine holds, foreseen: each path and command that says
// one is there; the Library answered, each plugin of it read once.
export async function foreseeHeld(
    context: Context,
    reads: Reads,
    given: {
        readonly library: Library;
        readonly system: System;
        readonly wanted: readonly string[];
    },
): Promise<Library> {
    const library = reads.library(given.library);
    const manifests = await closure(context, library, given.wanted);
    const apps = manifests.map((one) => one.app ?? {});
    const ways = apps.flatMap((app) => entries(app).filter((one) => fits(one, given.system)));
    const signs = [
        ...apps.map((app) => app['installed-if']),
        ...ways.map((one) => one.installedIf),
    ];
    reads.foresee(
        signs
            .filter((one): one is InstalledIf => one !== undefined)
            .map(signProbe)
            .filter((one) => one !== undefined),
        probed,
    );
    return library;
}

// value: the statuses past which a run says nothing of the names asked: a program not found or not run, a signal, a
// connection lost.
const unran = 126;

// value: the most names one read asks, so the answer of them all stays far below the mebibyte a run keeps of what a
// guest prints.
const mostNames = 40;

type Grouping = {
    readonly group: readonly string[];
    readonly options: readonly string[];
    readonly provider: Provider;
};

// value: what the words a manager printed for a group say of each name; none for a name alone, which is only there.
function worded(
    { exact }: Provider,
    group: readonly string[],
    output: string,
): 'silent' | ReadonlyMap<string, string> {
    if (group.length === 1) {
        return new Map();
    }
    const read = exact?.apart?.(group, output);
    return read === undefined || read.size === 0 ? 'silent' : read;
}

// value: what one read of a group of names says: the answer of each, none for a name alone, which only says it is
// there; that it misses one of them; or nothing, from a manager that did not run or whose words are not read.
async function together(
    context: Context,
    machine: Machine,
    { group, options, provider }: Grouping,
): Promise<'missing' | 'silent' | ReadonlyMap<string, string>> {
    const { exact, newest } = provider;
    const alone = group.length === 1;
    const words = alone ? exact?.asks(group[0] ?? '', options) : newest?.asks(group, options);
    if (words === undefined) {
        return 'silent';
    }
    const ran = await machine.run(context, ...inC(words));
    if (ran.exit !== 0) {
        return alone || ran.exit < 0 || ran.exit >= unran ? 'silent' : 'missing';
    }
    return worded(provider, group, ran.output);
}

// invariant: a manager that fails a read of several names, because it holds not one of them, is asked again from the
// first of them, one name then twice as many each time, up to the first it misses: the plan refuses on that one, so
// none past it is asked. The last name before the end of a failed read is that one, and is left to the plan. A manager
// that did not run, or whose reads of several names say nothing, is asked no other here: the plan asks each name alone.
async function several(
    context: Context,
    machine: Machine,
    provider: Provider,
    asked: { readonly names: readonly string[]; readonly options: readonly string[] },
): Promise<ReadonlyMap<string, string>> {
    const { names, options } = asked;
    const found = new Map<string, string>();
    let at = 0;
    let size = mostNames;
    let failed = Number.POSITIVE_INFINITY;
    while (at + 1 < Math.min(failed, names.length)) {
        size = at + size < failed ? size : 1;
        const group = names.slice(at, at + size);
        const read = await together(context, machine, { group, options, provider });
        if (read === 'silent') {
            break;
        }
        if (read === 'missing') {
            failed = at + group.length;
            size = 1;
            continue;
        }
        for (const [name, output] of read) {
            found.set(name, output);
        }
        at += group.length;
        size = failed === Number.POSITIVE_INFINITY ? mostNames : size * 2;
    }
    return found;
}

// value: the names of a manager that keeps no record it does not hold yet, which alone a plan asks it for.
async function missing(
    context: Context,
    machine: Machine,
    provider: Provider,
    names: readonly string[],
): Promise<readonly string[]> {
    const { globals } = provider;
    if (globals === undefined) {
        return names;
    }
    const wanted: string[] = [];
    for (const name of names) {
        const kept = await globallyKept(context, machine, globals, [name]);
        if (!kept.holds) {
            wanted.push(name);
        }
    }
    return wanted;
}

// value: each question asked alone, a few at a time.
async function apiece(
    context: Context,
    machine: Machine,
    open: readonly Words[],
): Promise<readonly Answer[]> {
    const waiting = [...open];
    const answers: Answer[] = [];
    const asking = async (): Promise<void> => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
            const ran = await machine.run(context, ...next).catch(() => undefined);
            if (ran !== undefined) {
                answers.push([next, ran]);
            }
        }
    };
    await Promise.all(Array.from({ length: atOnce }, asking));
    return answers;
}

// value: the names a plan asks one manager for, foreseen: asked in one read of a manager that takes several names, and
// a few at a time of any other.
function foreseeNames(
    reads: Reads,
    provider: Provider,
    names: readonly string[],
    options: readonly string[],
): void {
    const { exact } = provider;
    if (exact === undefined) {
        return;
    }
    const asks = (name: string): Words => inC(exact.asks(name, options));
    const byKey = new Map(names.map((name) => [JSON.stringify(asks(name)), name]));
    reads.foresee(names.map(asks), async (context, machine, open) => {
        const still = open.flatMap((words) => byKey.get(JSON.stringify(words)) ?? []);
        const asked = await missing(context, machine, provider, still);
        if (exact.apart === undefined) {
            return await apiece(context, machine, asked.map(asks));
        }
        const answered = await several(context, machine, provider, { names: asked, options });
        return [...answered].map(([name, output]): Answer => [asks(name), { exit: 0, output }]);
    });
}

// invariant: the names of the plugins a plan may install are foreseen by manager; apt's once its lists are read, since
// its questions say where they are. A plugin whose record is settled as its file stands asks its manager nothing. The
// lists answered are the ones given.
export function foreseeing(
    reads: Reads,
    lists: Lists,
    given: { readonly chosen: readonly Chosen[]; readonly records: readonly Install[] },
): Lists {
    const wanted = new Map<string, string[]>();
    for (const { method, name, source } of given.chosen) {
        const at = given.records.find((record) => record.plugin === name);
        const settled = at !== undefined && at.begun !== true && at.source === source;
        if (method !== undefined && !settled) {
            const by = way(method);
            const names = managed(method).filter((one) => named(by, one));
            wanted.set(by, [...(wanted.get(by) ?? []), ...names]);
        }
    }
    const foresee = (by: string, options: readonly string[]): void => {
        const provider = providerOf(by);
        if (provider !== undefined) {
            foreseeNames(reads, provider, wanted.get(by) ?? [], options);
        }
        wanted.delete(by);
    };
    for (const by of [...wanted.keys()].filter((one) => one !== 'apt')) {
        foresee(by, []);
    }
    return {
        options: async (context, plugin) => {
            const options = await lists.options(context, plugin);
            foresee('apt', options);
            return options;
        },
    };
}
