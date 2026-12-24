import { shownAddress } from '../../../../kernel/secret/address.ts';
import { writesUnknown, writes as writing } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Script } from '../../../../plugin/manifest.ts';
import { noSuchPackage } from '../../contract/modes.ts';
import { runsScript, whole } from './handed.ts';
import { removalStep, root, scriptedStep, shellOf, way } from './method.ts';
import type { Method } from './method.ts';
import { packaged } from './providers/pkg.ts';
import { providerOf } from './providers/registry.ts';

// value: the names an install record keeps of a method: none for a manager that keeps no record.
export function names(method: Method): readonly string[] {
    return providerOf(way(method))?.records === true ? [...method.names] : [];
}

// value: every name a method asks of a manager, each confirmed held exactly before a step asks it.
export function managed(method: Method): readonly string[] {
    return [...method.names];
}

// value: the shell a script runs by, named from the root, so no `sh` or `bash` found earlier on a PATH runs in its place
// (plan amendment 204).
const shells = { bash: '/bin/bash', sh: '/bin/sh' } as const;

// value: the most bytes a fetched script's body may hold: half of what a command is handed on its input.
export const mostBody = 128 * 1024;

// value: what a script install asked, its record's one name: the address it fetches as it is shown, or the words it runs.
export function asked(script: Script): string {
    return (script.run ?? '') === '' ? shownAddress(script.url ?? '') : (script.run ?? '');
}

// value: the address an install hands to the tool that fetches it, whole; none for a way that names none.
export function fetchedFrom(method: Method): string | undefined {
    return method.pkg?.url ?? method.script?.url;
}

function rooted(steps: readonly Step[], asRoot: boolean): readonly Step[] {
    return asRoot ? steps.map((step) => step.asRoot()) : steps;
}

// value: what an install's steps are built from besides its method: the body a script fetched, none for every other
// way or for a plan, which fetches nothing; the version its manager holds each name at, as the manager itself
// answered; and the sum of the plugin, which names a fetched script beside its address.
export type Confirmed = {
    readonly body: string;
    readonly held: ReadonlyMap<string, string>;
    readonly program?: string | undefined;
    readonly source: string;
    readonly user?: string | undefined;
};

// value: the version a manager holds a name at, as it answered; a name it answered no version of is refused, since no
// step may ask a manager for a package at a version the plan did not show.
function versionOf(pkg: string, held: ReadonlyMap<string, string>): string {
    const at = held.get(pkg) ?? '';
    if (at === '') {
        throw noSuchPackage.of(`${pkg}: no version was answered for it`);
    }
    return at;
}

// invariant: the steps of an install, one per name its manager is asked, each built by its provider and saying what
// it may change; a script cannot say its writes, so its step says why, and the plan that holds it asks the owner. A
// script fetched from its address runs the very bytes that were fetched, handed whole to the shell
// its plugin names (`sh` or `bash`, plan amendment 203 (a), by `/bin/sh` or `/bin/bash`, plan amendment 204), never
// piped, never fetched or read again. A method its app or itself marks `sudo: true`, or whose manager installs as
// root (apt), gives admin steps, which run through the one port of root alone. A step that asks a manager names the
// package at the version the manager holds it at, so the plan shows the exact package, and asks apt, Bun and uv for
// that very version, so a list refreshed before it runs never installs another; Homebrew installs no cask nor formula
// at a version, and is asked again just before its step. An installer package of macOS is one admin step that fetches
// it and installs it (`packaged`).
export function installs(
    name: string,
    app: App,
    method: Method,
    confirmed: Confirmed,
): readonly Step[] {
    const { body, held, source } = confirmed;
    if (way(method) === 'script') {
        const run = method.script?.run ?? '';
        const step = writesUnknown(
            scriptedStep(name, method, source),
            runsScript(shells[shellOf(method)]),
            'it runs a script, whose writes are not declared',
        );
        return rooted([step.given(whole([], run === '' ? body : run))], root(app, method));
    }
    if (way(method) === 'pkg' && method.pkg !== undefined) {
        return [packaged(name, method.pkg, confirmed.user)];
    }
    const install = providerOf(way(method))?.install;
    const steps =
        install === undefined
            ? []
            : method.names.map((pkg) =>
                  install({
                      pkg,
                      plugin: name,
                      program: confirmed.program,
                      version: versionOf(pkg, held),
                  }),
              );
    return rooted(steps, root(app, method));
}

// invariant: the step of an install whose manager an earlier step of the same plan installs, as the plan shows it: it
// names its package, checked once that manager is installed, and runs only as the step `installs` builds then, at the
// version the manager answers just before it (plan amendment 199, EXACT-LATER). apt is always on a machine, so its
// names are always asked at plan time.
export function later(name: string, app: App, method: Method, says: string): readonly Step[] {
    const checked = `, checked once ${says} is installed`;
    const shown = providerOf(way(method))?.later;
    return rooted(
        shown === undefined ? [] : method.names.map((pkg) => shown(pkg, name, checked)),
        root(app, method),
    );
}

// invariant: the step that refreshes apt's lists, first of a plan whose steps ask apt for a name, as root when they
// run as root. It says that each version the plan shows was read from apt's archive when the plan was read, as the
// user and into a folder plans keep, so the refresh brings the machine's lists to it: the plan is shown, and
// may be read by a call that never carries it, before anything refreshes them (amendments 139 (Q2) and 156).
export function refreshes(asRoot: boolean): Step {
    const step = writing(
        "refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest",
        ['apt-get', 'update', '-qq'],
        '/var/lib/apt/lists',
    );
    return asRoot ? step.asRoot() : step;
}

// invariant: the steps of an update, one per name the record holds, through the manager it was installed by, each
// naming the package at the version its manager holds it at, and apt asked to upgrade to that very version.
export function updates(
    name: string,
    app: App,
    method: Method,
    record: { readonly names: readonly string[]; readonly held: ReadonlyMap<string, string> },
): readonly Step[] {
    const update = providerOf(way(method))?.update;
    const steps =
        update === undefined
            ? []
            : record.names.map((pkg) =>
                  update({ pkg, plugin: name, version: versionOf(pkg, record.held) }),
              );
    return rooted(steps, root(app, method));
}

// invariant: a removal runs as root where the manifest says `sudo: true`, on the app or on the way of the record's
// manager that asks it for the names the record holds, or where that manager installs as root (apt).
export function removesAsRoot(
    app: App,
    given: string,
    held: readonly string[],
    ways: readonly Method[],
): boolean {
    const same = (method: Method): boolean =>
        method.names.length === held.length && method.names.every((one, at) => one === held[at]);
    return (
        ways.some((method) => way(method) === given && same(method) && root(app, method)) ||
        root(app, { manager: given })
    );
}

// invariant: the step of a removal takes the names given and nothing else: no automatic removal of what they pulled
// in ever runs, so what they alone brought stays.
export function removes(
    name: string,
    given: string,
    taken: readonly string[],
    { along = [], asRoot }: { readonly along?: readonly string[]; readonly asRoot: boolean },
): readonly Step[] {
    const remove = providerOf(given)?.remove;
    if (taken.length === 0 || remove === undefined) {
        return [];
    }
    return rooted(remove(taken, name, along), asRoot);
}

// invariant: what a script did is taken back by the script its plugin has for that, with the same rights; a plugin that
// has none leaves it.
export function undoes(name: string, app: App, method: Method): readonly Step[] {
    const { removal } = method;
    if (removal === undefined) {
        return [];
    }
    const step = writesUnknown(
        removalStep(name, removal),
        runsScript(shells.sh),
        'it runs a script, whose writes are not declared',
    );
    return rooted([step.given(whole([], removal))], root(app, method));
}
