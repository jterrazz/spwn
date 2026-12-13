import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { recordUnreadable } from '../../contract/modes.ts';
import { brings, way } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { order } from '../domain/order.ts';
import { named, quoted } from '../domain/places.ts';
import type { Library, Records, Root } from './gateway/gateway.ts';
import { namedBy, readOnce } from './named.ts';
import { loaded } from './resolving.ts';
import type { Loaded, Policies } from './resolving.ts';
import { systemOf } from './system.ts';
import type { Waiting } from './system.ts';

// value: what the brick is handed: the Library, the records, the port of root of each machine, the guard that says
// whether a program reaches root by itself, the confinement a script that is no admin step runs under on a Mac, and
// the kernel's wait a probe of a machine's system is timed by.
export type Handed = {
    readonly library: Library;
    readonly records: Records;
    readonly root: Root | undefined;
    readonly escalates: ((program: string) => boolean) | undefined;
    readonly confine: ((argv: readonly string[]) => readonly string[]) | undefined;
    readonly wait: Waiting;
};

// value: a plugin of a plan, read: its manifest, the method chosen for the machine, when it has an app, the digest of
// what the Library gave, which the owner consents to, and, for an item kept by the manager that installed it, the
// manager the policy now picks (`moves`) and what in the policy forbids the one it is kept by (`forbidden`).
export type Chosen = {
    readonly name: string;
    readonly manifest: Manifest;
    readonly method: Method | undefined;
    readonly source: string;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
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

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: which of the names given the machine holds, as the manager of a way confirms it now, each asked once in the
// order given; none for a way that keeps no record. apt holds a name only when dpkg-query answers it with a version,
// never one it knows of with none. Homebrew holds a cask or a formula its list of that way names, every formula poured
// for another among them. A list of Homebrew that cannot be read rejects.
export async function heldOf(
    context: Context,
    machine: Machine,
    given: string,
    names: readonly string[],
): Promise<(name: string) => boolean> {
    if (given === 'cask' || given === 'brew') {
        const listed = await machine.run(
            context,
            'brew',
            'list',
            given === 'brew' ? '--formula' : '--cask',
        );
        const kegs = listed.output.split(/\s+/u);
        return (name) => kegs.includes(name);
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
    one: { readonly method: Method; readonly seen: boolean },
    walk: Walk,
    walking: Walking,
): readonly string[] {
    const by = way(one.method);
    if (one.seen || by === 'script' || walk.system.ways.includes(by)) {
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
            ...(method === undefined
                ? []
                : bringing({ method, seen: one.seen ?? false }, walk, walking)),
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
        if (one === undefined || !('manifest' in one)) {
            return [];
        }
        const { forbidden, manifest, method, moves, source } = one;
        return [{ forbidden, manifest, method, moves, name, source }];
    });
}

// invariant: the plugins asked, and every one they require, read from the Library in the order they install in, each
// read once and only when the order reaches it, as the oracle reads them; each app's manager resolved by the policy
// the plan is asked with and the manager the machine's records installed it by (`resolve`), a record still begun
// holding its manager as a settled one does, so an install cut short is finished by the manager that began it, never
// by another that appeared since or that the policy now picks; a record that cannot be read refusing the plan rather
// than choosing a manager without it; a manager no system gives brought only when a file of the plan names a plugin
// that brings it; an app no manager can install refuses the whole plan.
export async function read(
    context: Context,
    handed: Handed,
    machine: Machine,
    asked: {
        readonly wanted: readonly string[];
        readonly requiring: boolean;
        readonly policies?: Policies | undefined;
    },
): Promise<readonly Chosen[]> {
    const system = await systemOf(context, machine, handed.wait);
    const records = await recordsOf(context, handed, machine);
    const library = readOnce(handed.library);
    const managers = namedBy(context, library, asked);
    const seen = new Map<string, Promise<boolean>>();
    const globals = new Map<string, Promise<readonly string[]>>();
    const recorded = new Map(records.map((one) => [one.plugin, one.way] as const));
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
            loads.set(
                next,
                await loaded(context, library, next, {
                    globals,
                    machine,
                    named: managers,
                    policies: asked.policies,
                    recorded,
                    seen,
                    system,
                }),
            );
        }
    }
}
