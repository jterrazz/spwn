import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { Provider } from '../../contract/provider.ts';
import { entries, fits, way } from '../domain/method.ts';
import type { System } from '../domain/method.ts';
import { named } from '../domain/places.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { same } from '../domain/record.ts';
import { inC } from '../domain/spoken.ts';
import { managed } from '../domain/steps.ts';
import type { Lists } from './archive.ts';
import type { Library } from './gateway/gateway.ts';
import { apiece, missing, several } from './grouped.ts';
import type { Answer } from './grouped.ts';
import { inventoryOf, signProbes } from './held.ts';
import type { Chosen } from './reading.ts';
import type { Reads, Together, Words } from './reads.ts';

export { readsOf } from './reads.ts';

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

// value: a probe as `signProbes` words it, by its kind and what it looks for.
function kindOf(words: Words): readonly [kind: string, looked: string] {
    const looked = words.at(-1) ?? '';
    const line = words[2] ?? '';
    if (!line.startsWith('test ')) {
        return ['command', looked];
    }
    return [line.includes('$HOME') ? 'home' : 'path', looked];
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
        signs.filter((one): one is InstalledIf => one !== undefined).flatMap(signProbes),
        probed,
    );
    return library;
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
        const answered = await several(context, machine, provider, {
            names: asked,
            options,
            together: reads.together,
        });
        return [...answered].map(([name, ran]): Answer => [asks(name), ran]);
    });
}

// invariant: the names of the plugins a plan may install are foreseen by manager; apt's once its lists are read, since
// its questions say where they are. What the machine holds is read beside those lists, which it does not wait for, and
// the names of the plugins the other key of the file installs next are asked with these. A plugin whose record is
// settled as its file stands asks its manager nothing.
export function foreseeing(
    reads: Reads,
    lists: Lists,
    given: {
        readonly chosen: readonly Chosen[];
        readonly later: () => Promise<readonly Chosen[]>;
        readonly records: readonly Install[];
    },
): Lists {
    const wanted = new Map<string, string[]>();
    const wants = (chosen: readonly Chosen[]): void => {
        for (const { method, name, runs, source } of chosen) {
            const at = given.records.find((record) => record.plugin === name);
            const settled = at !== undefined && at.begun !== true && same(at, { runs, source });
            if (method !== undefined && !settled) {
                const by = way(method);
                const names = managed(method).filter((one) => named(by, one));
                wanted.set(by, [...(wanted.get(by) ?? []), ...names]);
            }
        }
    };
    const foresee = (by: string, options: readonly string[]): void => {
        const provider = providerOf(by);
        if (provider !== undefined) {
            foreseeNames(reads, provider, [...new Set(wanted.get(by))], options);
        }
        wanted.delete(by);
    };
    wants(given.chosen);
    for (const by of [...wanted.keys()].filter((one) => one !== 'apt')) {
        foresee(by, []);
    }
    return {
        options: async (context, plugin) => {
            if (!wanted.has('apt')) {
                return await lists.options(context, plugin);
            }
            const [options, later] = await Promise.all([
                lists.options(context, plugin),
                given.later().catch(() => []),
                inventoryOf(context, reads.machine, 'apt').catch(() => undefined),
            ]);
            wants(later);
            foresee('apt', options);
            return options;
        },
    };
}
