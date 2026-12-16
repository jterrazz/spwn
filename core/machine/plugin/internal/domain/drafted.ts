import type { Manifest } from '../../../../plugin/manifest.ts';
import { entries, fits } from './method.ts';
import type { Method, System } from './method.ts';
import { providerOf } from './providers/registry.ts';

// value: one package a manager of a machine holds that its owner asked it for: the manager, by its key of `install:`,
// the name its own list gives, and the version when that list says one.
export type Held = {
    readonly manager: string;
    readonly name: string;
    readonly version?: string | undefined;
};

// value: a plugin of the Library a machine already holds: its Library name, the manager that holds it, the packages
// its app names for that manager, and whether it is plumbing a plan brings by itself (a manager, an internal plugin),
// which a draft never lists.
export type Known = {
    readonly plugin: string;
    readonly manager: string;
    readonly packages: readonly string[];
    readonly brought: boolean;
};

// value: what a machine holds, sorted against the Library: the plugins it knows, by name, and what it lacks, to sort.
export type Sorted = {
    readonly known: readonly Known[];
    readonly unsorted: readonly Held[];
};

// value: a name as its manager compares names: uv's `my_tool` is `my-tool`, mise's `node@22` is `node`.
function normalOf(manager: string): (name: string) => string {
    return providerOf(manager)?.globals?.normal ?? ((name) => name);
}

function taking(manager: string, name: string): string {
    return `${manager}\n${name}`;
}

// value: the ways of a plugin a machine holds: each way its app names for the system that asks a manager for names it
// holds every one of, with those names as the manager compares them.
function heldWays(
    manifest: Manifest | undefined,
    system: System,
    holds: ReadonlySet<string>,
): readonly (readonly [method: Method, names: readonly string[]])[] {
    const ways = manifest?.app === undefined ? [] : entries(manifest.app);
    return ways.flatMap((method) => {
        const names = method.names.map(normalOf(method.manager));
        const held =
            names.length > 0 &&
            fits(method, system) &&
            names.every((name) => holds.has(taking(method.manager, name)));
        return held ? [[method, names] as const] : [];
    });
}

// invariant: a plugin of the Library is one the machine holds when a way its app names for the machine's system asks
// a manager that was read for names it holds every one of; a way that names no package, a script or an installer
// package, is never matched, since no manager lists it. Of several plugins whose way asks one manager for the very
// same names, the first by name is the one known, as `holder` picks (plan amendment 202), and the others are left out
// rather than listed twice. A package a known plugin names is sorted; every other one the Library lacks, and stays in
// the order its manager listed it.
export function sorted(
    held: readonly Held[],
    library: ReadonlyMap<string, Manifest>,
    system: System,
): Sorted {
    const holds = new Set(held.map((one) => taking(one.manager, normalOf(one.manager)(one.name))));
    const taken = new Set<string>();
    const claimed = new Set<string>();
    const known: Known[] = [];
    for (const plugin of [...library.keys()].toSorted()) {
        const manifest = library.get(plugin);
        for (const [method, names] of heldWays(manifest, system, holds)) {
            const { manager } = method;
            for (const name of names) {
                taken.add(taking(manager, name));
            }
            const claim = taking(manager, names.toSorted().join(' '));
            if (!claimed.has(claim)) {
                claimed.add(claim);
                known.push({
                    brought: manifest?.internal === true || manifest?.manager !== undefined,
                    manager,
                    packages: method.names,
                    plugin,
                });
            }
        }
    }
    const unsorted = held.filter(
        (one) => !taken.has(taking(one.manager, normalOf(one.manager)(one.name))),
    );
    return { known, unsorted };
}

const summary =
    'A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.';

function quoted(text: string): string {
    return `'${text.replaceAll("'", "''")}'`;
}

// invariant: the draft is a Machinefile of the owner's folder, planned as it is written (E2E-FIX-A #2): its one key is
// `plugins`, each plugin known that is no plumbing, once, by its Library name, in the order of those names, under what
// it is said as a comment, which no reader of the file reads; no `kind:` and no `summary:`, which only a file of the
// Library says. It pins no manager and no version: the owner's files say which manager he prefers, and a machine that
// holds an item keeps it where it is (ADR-022).
export function draftOf(known: readonly Known[]): string {
    const names = [...new Set(known.filter((one) => !one.brought).map((one) => one.plugin))];
    const listed =
        names.length === 0
            ? 'plugins: []\n'
            : `plugins:\n${names.map((name) => `    - ${quoted(name)}\n`).join('')}`;
    return `# ${summary}\n${listed}`;
}

// value: a name a line of YAML may hold bare inside braces; any other is written as JSON writes a text.
const bare = /^[\dA-Za-z][\w.+@/-]*$/u;

// value: a name a parser of YAML would read bare as a number, a boolean or null rather than a text.
const typed =
    /^(?:[\d.+_-]+(?:e[+-]?\d+)?|0x[\da-f]+|0o[0-7]+|[yn]|yes|no|true|false|on|off|null)$/iu;

// value: a version a comment may end a line with: what a manager prints of one, and never a line of its own.
const versioned = /^[\w.+:~, -]+$/u;

// invariant: the list to sort is one line per package the Library lacks, written as an entry of `plugins:` names an
// item by its manager (`{ cask: ghostty }`, N1), so a line the owner keeps moves into a Machinefile as it is, but a
// formula of a tap (`user/tap/name`), which an item refuses (`places.ts`); a name a parser would read as a number, a
// boolean or null is quoted. The version its manager holds it at follows as a comment, which no reader of the file
// reads. Nothing to sort is the empty list.
export function toSortOf(unsorted: readonly Held[]): string {
    if (unsorted.length === 0) {
        return '[]\n';
    }
    return unsorted
        .map((one) => {
            const name =
                bare.test(one.name) && !typed.test(one.name) ? one.name : JSON.stringify(one.name);
            const at =
                one.version !== undefined && versioned.test(one.version) ? ` # ${one.version}` : '';
            return `- { ${one.manager}: ${name} }${at}\n`;
        })
        .join('');
}
