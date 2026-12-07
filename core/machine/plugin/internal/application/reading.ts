import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest, Method } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnreadable } from '../../contract/modes.ts';
import { brings, choose, way } from '../domain/method.ts';
import type { System } from '../domain/method.ts';
import { order } from '../domain/order.ts';
import { named, quoted } from '../domain/places.ts';
import type { Library, Records, Root } from './gateway/gateway.ts';

// value: what the brick is handed: the Library, the records, the port of root of each machine, the guard that says
// whether a program reaches root by itself, and the confinement a script that is no admin step runs under on a Mac.
export type Handed = {
    readonly library: Library;
    readonly records: Records;
    readonly root: Root | undefined;
    readonly escalates: ((program: string) => boolean) | undefined;
    readonly confine: ((argv: readonly string[]) => readonly string[]) | undefined;
};

// value: a plugin of a plan, read: its manifest, the method chosen for the machine, when it has an app, and the
// digest of what the Library gave, which the owner consents to.
export type Chosen = {
    readonly name: string;
    readonly manifest: Manifest;
    readonly method: Method | undefined;
    readonly source: string;
};

// value: what is thrown, as the error it is, or one that says it.
export function errorOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

export async function recordsOf(
    context: Context,
    handed: Handed,
    machine: Machine,
): Promise<readonly Install[]> {
    let kept: Awaited<ReturnType<Records['of']>>;
    try {
        kept = await handed.records.of(context, machine.name());
    } catch (error) {
        throw recordUnreadable.because(machine.name(), error);
    }
    const [records, damaged] = kept;
    if (damaged.length > 0) {
        throw recordUnreadable.of(damaged.join(', '));
    }
    for (const record of records) {
        const odd = [...record.names, ...record.added].find((name) => !named(record.way, name));
        if (odd !== undefined) {
            throw recordUnreadable.of(
                `${record.plugin} on ${record.machine}: it holds ${quoted(odd)}, which is no name of one package`,
            );
        }
    }
    return records;
}

// invariant: a machine is a Mac when its kernel says Darwin, and Homebrew's two ways, casks and formulae, are its ways
// when brew answers; any other is a Linux of the Debian family, the system every guest Spwn makes runs, whose way is
// apt.
export async function systemOf(context: Context, machine: Machine): Promise<System> {
    const ran = await machine.run(context, 'uname', '-s');
    if (ran.output.trim() !== 'Darwin') {
        return { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };
    }
    const listed = await machine.run(context, 'brew', 'list', '--cask').catch(() => undefined);
    return { families: [], os: 'macos', ways: listed?.exit === 0 ? ['cask', 'formula'] : [] };
}

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the names of the global packages `bun pm ls -g` printed, each line after the branch of its tree read as
// `name@version`, a scoped `@scope/name` whole.
function bunGlobals(output: string): readonly string[] {
    return output.split('\n').flatMap((line) => {
        const entry = /^[└├]── (?<entry>\S+)$/u.exec(line.trim())?.groups?.entry ?? '';
        const at = entry.lastIndexOf('@');
        return at > 0 ? [entry.slice(0, at)] : [];
    });
}

// value: which of the names given the machine holds, as the manager of a way confirms it now, each asked once in the
// order given; none for a way that keeps no record. apt holds a name only when dpkg-query answers it with a version,
// never one it knows of with none. Homebrew holds a cask or a formula its list of that way names, every formula poured
// for another among them. A list of Homebrew that cannot be read rejects. Bun, which keeps no record, holds a name its
// list of global packages names as that very package, read as the user through the guest's folders, Bun's own among
// them (plan amendment 204 (c)); a list it cannot read holds none.
export async function heldOf(
    context: Context,
    machine: Machine,
    given: string,
    names: readonly string[],
): Promise<(name: string) => boolean> {
    if (given === 'cask' || given === 'formula') {
        const listed = await machine.run(context, 'brew', 'list', `--${given}`);
        const kegs = listed.output.split(/\s+/u);
        return (name) => kegs.includes(name);
    }
    if (given === 'bun') {
        const listed = await machine.run(context, 'bun', 'pm', 'ls', '-g').catch(() => undefined);
        const globals = listed?.exit === 0 ? bunGlobals(listed.output) : [];
        return (name) => globals.includes(name);
    }
    const held = new Set<string>();
    if (given === 'apt') {
        for (const name of new Set(names)) {
            const ran = await machine
                .run(context, 'dpkg-query', '--show', format, name)
                .catch(() => undefined);
            if (ran?.exit === 0 && ran.output.trim() !== '') {
                held.add(name);
            }
        }
    }
    return (name) => held.has(name);
}

type Listing = { readonly read: ReadonlyMap<string, Manifest>; readonly unread: readonly Error[] };

// invariant: the search for the plugin that brings a way reads every plugin of the Library and sets apart each it
// cannot read, which fails a plan only when no plugin read brings the way, as it may be the one that would (MF day M1).
async function allOf(context: Context, library: Library): Promise<Listing> {
    const held = new Map<string, Manifest>();
    const unread: Error[] = [];
    for (const name of await library.plugins(context)) {
        try {
            const [manifest, found] = await library.plugin(context, name);
            if (found && manifest !== undefined) {
                held.set(name, manifest);
            }
        } catch (error) {
            unread.push(errorOf(error));
        }
    }
    return { read: held, unread };
}

// value: one plugin as the Library gave it: none held, a failure in reading it or choosing its method, or its
// manifest with the method chosen and the digest of what the Library gave.
type Loaded =
    | { readonly failure: Error; readonly held: boolean }
    | { readonly found: false }
    | { readonly manifest: Manifest; readonly method: Method | undefined; readonly source: string };

async function loaded(
    context: Context,
    library: Library,
    name: string,
    system: System,
): Promise<Loaded> {
    let got: Awaited<ReturnType<Library['plugin']>>;
    try {
        got = await library.plugin(context, name);
    } catch (error) {
        return { failure: errorOf(error), held: false };
    }
    const [manifest, found, source] = got;
    if (!found || manifest === undefined) {
        return { found: false };
    }
    if (manifest.app === undefined) {
        return { manifest, method: undefined, source };
    }
    try {
        return { manifest, method: choose(name, manifest.app, system), source };
    } catch (error) {
        return { failure: errorOf(error), held: true };
    }
}

// value: the failures of a reading, said as one: the first, or every one of them joined, the first its cause.
function joined(failures: readonly Error[]): Error {
    const [first] = failures;
    return failures.length === 1 && first !== undefined
        ? first
        : new Error(failures.map((one) => one.message).join('\n'), { cause: first });
}

type Walk = {
    readonly all: Error | Listing | undefined;
    readonly loads: ReadonlyMap<string, Loaded>;
    readonly requiring: boolean;
    readonly system: System;
};

// value: the mark of the Library's listing among the names a walk waits on, which no Library name can be.
const listing = ' all';

// value: what a walk learned so far: the failures it met, and the first plugin, or the listing, it met unread.
class Walking {
    readonly failures: Error[] = [];
    next: string | undefined;

    waits(name: string): void {
        this.next ??= name;
    }
}

// value: the plugin that gives the way of a method the machine lacks, from the listing once it is read.
function bringing(
    one: { readonly method: Method },
    walk: Walk,
    walking: Walking,
): readonly string[] {
    const by = way(one.method);
    if (by === 'script' || by === 'path' || walk.system.ways.includes(by)) {
        return [];
    }
    if (walk.all === undefined) {
        walking.waits(listing);
        return [];
    }
    if (walk.all instanceof Error) {
        walking.failures.push(walk.all);
        return [];
    }
    const giving = brings(one.method, walk.system, walk.all.read);
    if (giving.length === 0) {
        walking.failures.push(...walk.all.unread);
    }
    return giving;
}

function requiresOf(
    walk: Walk,
    walking: Walking,
): (name: string) => readonly [readonly string[], boolean] {
    return (name) => {
        const one = walk.loads.get(name);
        if (one === undefined) {
            walking.waits(name);
            return [[], true];
        }
        if ('failure' in one) {
            walking.failures.push(one.failure);
            return [[], one.held];
        }
        if ('found' in one) {
            return [[], false];
        }
        const { method } = one;
        const needs = [
            ...(one.manifest.requires ?? []),
            ...(method === undefined ? [] : bringing({ method }, walk, walking)),
        ];
        return [walk.requiring ? needs : [], true];
    };
}

// invariant: one walk of the order over what was read so far: the first plugin, or the listing, it meets unread is
// the next to read, and from there on the walk is told nothing true, so only what came before it counts.
function walked(
    wanted: readonly string[],
    walk: Walk,
): readonly [Walking, Error | readonly string[]] {
    const walking = new Walking();
    try {
        return [walking, order(wanted, requiresOf(walk, walking))];
    } catch (error) {
        return [walking, errorOf(error)];
    }
}

// value: the plugins of an order, each with what was read of it.
function chosenOf(
    ordered: readonly string[],
    loads: ReadonlyMap<string, Loaded>,
): readonly Chosen[] {
    return ordered.flatMap((name) => {
        const one = loads.get(name);
        return one !== undefined && 'manifest' in one
            ? [{ manifest: one.manifest, method: one.method, name, source: one.source }]
            : [];
    });
}

// invariant: the plugins asked, and every one they require, read from the Library in the order they install in, each
// read once and only when the order reaches it, as the oracle reads them; a plugin's app with no method for the
// machine's system refuses the whole plan.
export async function read(
    context: Context,
    handed: Handed,
    machine: Machine,
    asked: { readonly wanted: readonly string[]; readonly requiring: boolean },
): Promise<readonly Chosen[]> {
    const system = await systemOf(context, machine);
    const loads = new Map<string, Loaded>();
    let all: Error | Listing | undefined;
    for (;;) {
        const [walking, ordered] = walked(asked.wanted, {
            all,
            loads,
            requiring: asked.requiring,
            system,
        });
        const { next } = walking;
        if (next === undefined) {
            if (walking.failures.length > 0) {
                throw joined(walking.failures);
            }
            if (ordered instanceof Error) {
                throw ordered;
            }
            return chosenOf(ordered, loads);
        }
        if (next === listing) {
            all = await allOf(context, handed.library).catch(errorOf);
        } else {
            loads.set(next, await loaded(context, handed.library, next, system));
        }
    }
}
