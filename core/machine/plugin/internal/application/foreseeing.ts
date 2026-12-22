import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { Provider } from '../../contract/provider.ts';
import { entries, fits, way } from '../domain/method.ts';
import type { System } from '../domain/method.ts';
import { named } from '../domain/places.ts';
import { providerOf } from '../domain/providers/registry.ts';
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
const probing = [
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

const probed: Together = async (context, machine, open) => {
    const ran = await machine.run(context, '/bin/sh', '-c', probing, 'sh', ...open.flatMap(kindOf));
    const said = ran.output.split('\n').slice(0, -1);
    if (said.length !== open.length || !said.every((one) => /^\d{1,3}$/u.test(one))) {
        return [];
    }
    return open.map((words, at): Answer => [words, { exit: Number(said[at]), output: '' }]);
};

// value: the words that ask dpkg the version it holds one package at, as `heldOf` asks them.
function versionProbe(name: string): Words {
    return [
        'dpkg-query',
        '--show',
        ['--showformat=$', String.raw`{Version}\n`].join(''),
        name,
    ];
}

const versions = ['--showformat=$', String.raw`{Package}\t$`, String.raw`{Version}\n`].join('');

// invariant: dpkg fails a read of several names when it holds not one of them, and still prints the ones it holds.
const installed: Together = async (context, machine, open) => {
    const names = open.map((words) => words.at(-1) ?? '');
    const ran = await machine.run(context, 'dpkg-query', '--show', versions, ...names);
    if (ran.exit > 1) {
        return [];
    }
    const at = new Map<string, string>();
    for (const line of ran.output.split('\n')) {
        const [name = '', version = ''] = line.split('\t');
        if (!at.has(name) && version !== '') {
            at.set(name, version);
        }
    }
    return open.map((words, index): Answer => {
        const version = at.get(names[index] ?? '');
        return version === undefined
            ? [words, { exit: 1, output: '' }]
            : [words, { exit: 0, output: `${version}\n` }];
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
// one is there, and each package of apt they install.
export async function foreseeHeld(
    context: Context,
    reads: Reads,
    given: {
        readonly library: Library;
        readonly system: System;
        readonly wanted: readonly string[];
    },
): Promise<void> {
    const apps = (await closure(context, given.library, given.wanted)).map((one) => one.app ?? {});
    const ways = apps.flatMap((app) => entries(app).filter((one) => fits(one, given.system)));
    const signs = [...apps.map((app) => app['installed-if']), ...ways.map((one) => one.installedIf)];
    reads.foresee(
        signs
            .filter((one): one is InstalledIf => one !== undefined)
            .map(signProbe)
            .filter((one) => one !== undefined),
        probed,
    );
    const packages = ways.filter((one) => way(one) === 'apt').flatMap((one) => one.names);
    reads.foresee(packages.map(versionProbe), installed);
}

// invariant: a manager that fails a read of several names, because it holds not one of them, is asked by halves, so
// the name it misses is found in few reads and is then refused by its own.
async function several(
    context: Context,
    machine: Machine,
    provider: Provider,
    asked: { readonly names: readonly string[]; readonly options: readonly string[] },
): Promise<ReadonlyMap<string, string>> {
    const { names, options } = asked;
    const { exact, newest } = provider;
    if (names.length < 2 || exact?.apart === undefined || newest === undefined) {
        return new Map();
    }
    const ran = await machine.run(context, ...newest.asks(names, options));
    if (ran.exit === 0) {
        return exact.apart(names, ran.output);
    }
    const half = Math.ceil(names.length / 2);
    const [first, rest] = [names.slice(0, half), names.slice(half)];
    return new Map([
        ...(await several(context, machine, provider, { names: first, options })),
        ...(await several(context, machine, provider, { names: rest, options })),
    ]);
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
        const { holds } = await globallyKept(context, machine, globals, [name]);
        if (!holds) {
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
    const byKey = new Map(names.map((name) => [JSON.stringify(exact.asks(name, options)), name]));
    reads.foresee(
        names.map((name) => exact.asks(name, options)),
        async (context, machine, open) => {
            const still = open.flatMap((words) => byKey.get(JSON.stringify(words)) ?? []);
            const asked = await missing(context, machine, provider, still);
            if (exact.apart === undefined) {
                return await apiece(
                    context,
                    machine,
                    asked.map((name) => exact.asks(name, options)),
                );
            }
            const answered = await several(context, machine, provider, { names: asked, options });
            return [...answered].map(
                ([name, output]): Answer => [exact.asks(name, options), { exit: 0, output }],
            );
        },
    );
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
