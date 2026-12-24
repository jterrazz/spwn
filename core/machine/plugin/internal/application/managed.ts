import type { Context } from '../../../../kernel/confirmation/context.ts';
import { holder } from '../../../../plugin/held.ts';
import type { App, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { MoveInput } from '../../contract/inputs.ts';
import { heldForbidden, managerForbidden, noWay } from '../../contract/modes.ts';
import { entries, fits, managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { coverer, covers } from '../domain/ranking.ts';
import type { Bringers } from '../domain/resolution.ts';
import { names } from '../domain/steps.ts';
import type { Library } from './gateway/gateway.ts';
import type { Policies } from './resolving.ts';
import type { systemOf } from './system.ts';

export type Listing = {
    readonly read: ReadonlyMap<string, Manifest>;
    readonly unread: readonly Error[];
};

// invariant: the search for the plugin that brings a way reads every plugin of the Library and sets apart each it
// cannot read, and each source it cannot read, which fail a plan only when no plugin read brings the way, as one of
// them may be the one that would (MF day M1).
export async function allOf(context: Context, library: Library): Promise<Listing> {
    const held = new Map<string, Manifest>();
    const unread: Error[] = [];
    const plugins = await library.plugins(context, (error) => {
        unread.push(error);
    });
    const batch = 8;
    for (let at = 0; at < plugins.length; at += batch) {
        const chunk = plugins.slice(at, at + batch);
        const results = await Promise.allSettled(
            chunk.map(async (name) => await library.plugin(context, name)),
        );
        for (const [index, result] of results.entries()) {
            if (result.status === 'rejected') {
                const error: unknown = result.reason;
                unread.push(error instanceof Error ? error : new Error(String(error)));
            } else {
                const [manifest, found] = result.value;
                const name = chunk[index];
                if (found && manifest !== undefined && name !== undefined) {
                    held.set(name, manifest);
                }
            }
        }
    }
    return { read: held, unread };
}

// value: the plugin that brings each manager, for a refusal to name. While a plugin cannot be read, it may be the one, so
// a manager no other brings is not said to have none.
export async function bringersOf(context: Context, library: Library): Promise<Bringers> {
    const all = await allOf(context, library).catch(() => undefined);
    return (manager) => {
        const by = all && holder(all.read, (manifest) => managersOf(manifest).includes(manager));
        return by ?? (all?.unread.length === 0 ? '' : undefined);
    };
}

// value: the keys a word covers, and what was not read that may give it others.
export type Covered = { readonly keys: readonly string[]; readonly unread: readonly Error[] };

// value: what an act by that word says of each thing that was not read.
export function saidUnread(word: string, { unread }: Covered): readonly string[] {
    return unread.map(
        (error) =>
            `${word}: read as that one manager, since what may bring it was not read: ${error.message}`,
    );
}

// invariant: a manager named on the command line (`--manager`, `--to`) covers every key of `install:` the plugin that
// brings it answers to, by its `manager: { keys }`: `brew` is Homebrew's formulae and casks alike; a word no plugin
// brings, `cask` or `apt`, covers that key alone. While something of the Library is not read, it may hold the plugin that
// brings that word, so each failure is handed beside the word's own key.
export async function keysOf(context: Context, library: Library, word: string): Promise<Covered> {
    if (word === '') {
        return { keys: [], unread: [] };
    }
    const { read, unread } = await allOf(context, library);
    const bringing = [...read]
        .filter(([, manifest]) => (manifest.provides ?? []).includes(word))
        .map(([, manifest]) => manifest.manager?.keys ?? [])
        .find((keys) => keys.length > 0);
    return bringing === undefined ? { keys: [word], unread } : { keys: bringing, unread: [] };
}

// value: what in a file's policy forbids a manager for a plugin, each word covering the keys its manager answers to
// (`coverer`): a `deny` of it, or a `via` that pins another; none when nothing does, or no file rules the machine.
export function forbiddenBy(
    policies: Policies | undefined,
    plugin: string,
    manager: string,
): string | undefined {
    if (policies === undefined) {
        return undefined;
    }
    const via = policies.pins.get(plugin)?.via;
    const denied = coverer(policies.deny, manager);
    if (denied !== undefined) {
        return `the file denies ${denied}`;
    }
    return via !== undefined && !covers([via], manager) ? `the file pins ${via}` : undefined;
}

// invariant: a move never installs by a manager the file the machine follows forbids for the plugin: refused before
// anything is removed or run.
export function movable(policies: Policies | undefined, plugin: string, manager: string): void {
    const forbidden = forbiddenBy(policies, plugin, manager);
    if (forbidden !== undefined) {
        throw managerForbidden.of(`${plugin} by ${manager}: ${forbidden}`);
    }
}

// invariant: an update never runs the upgrade of a manager the file the machine follows forbids for a record's
// plugin, a `deny` of it or a `via` to another: the update is refused before anything runs, and the item moves only
// once the owner removes it and applies (ADR-022).
export function updatable(policies: Policies | undefined, records: readonly Install[]): void {
    for (const record of records) {
        const forbidden = forbiddenBy(policies, record.plugin, record.way);
        if (forbidden !== undefined) {
            throw heldForbidden.of(
                `${record.plugin}: held by ${record.way}; ${forbidden}, and an update never runs it: remove it, then apply`,
            );
        }
    }
}

// value: the method of the manager a move names, by any key it answers to (`keysOf`), that fits the machine's system
// and asks it for a name, one of another key than the record's first; none refuses the move, by what was not read when
// it may bring the way.
export function methodTo(
    app: App,
    input: Covered & MoveInput & { readonly from: string },
    system: Awaited<ReturnType<typeof systemOf>>,
): Method {
    const fitting = entries(app).filter(
        (method) =>
            input.keys.includes(way(method)) && names(method).length > 0 && fits(method, system),
    );
    const to = fitting.find((method) => way(method) !== input.from) ?? fitting[0];
    if (to === undefined) {
        throw input.unread[0] ?? noWay.of(`${input.plugin} by ${input.to}`);
    }
    return to;
}
