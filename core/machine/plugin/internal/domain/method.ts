import { holder } from '../../../../plugin/held.ts';
import type { App, Manifest, Pkg, Script, Scripted } from '../../../../plugin/manifest.ts';
import { sudo } from '../../../../plugin/words.ts';
import { providerOf, providers } from './providers/registry.ts';

// value: what the plan reads of the machine to choose a manager: its system, the families it belongs to, and the
// managers it holds, by their keys (`present`): those of the system itself (apt on Debian, Homebrew's two on a Mac
// where brew answers), those a plugin recorded on the machine brings, and the script, always there.
export type System = {
    readonly os: string;
    readonly families: readonly string[];
    readonly ways: readonly string[];
};

// value: one way an app is installed: the manager it is asked of, by its key, the names asked of it, the system it
// is for, what it asks of the machine, for a script its words and how drift sees it, and for an installer package of
// macOS its address and the sum that pins it.
export type Method = {
    readonly manager: string;
    readonly names: readonly string[];
    readonly os?: string | undefined;
    readonly family?: string | undefined;
    readonly needs?: readonly 'sudo'[];
    readonly script?: Script;
    readonly creates?: string | undefined;
    readonly check?: string | undefined;
    readonly pkg?: Pkg;
};

function scripted(entry: Scripted): Method {
    const { check, creates, family, needs, os, run, shell, url } = entry;
    return {
        check,
        creates,
        family,
        manager: 'script',
        names: [],
        os,
        ...(needs === undefined ? {} : { needs }),
        script: {
            ...(run === undefined ? {} : { run }),
            ...(url === undefined ? {} : { url }),
            ...(shell === undefined ? {} : { shell }),
        },
    };
}

function packaged(manager: string, names: readonly string[]): Method {
    const runs = providerOf(manager)?.runs;
    const os = runs?.os.length === 1 ? runs.os[0] : undefined;
    return { family: runs?.family, manager, names, os };
}

// value: every way an app names under `from:`, one per package manager and one per script, in the registry's order:
// the order `from:` is written in means nothing.
export function entries(app: App): readonly Method[] {
    const from = app.from ?? {};
    const named: Method[] = [];
    if (from.apt !== undefined) {
        named.push(packaged('apt', from.apt));
    }
    for (const key of ['brew', 'cask', 'bun', 'uv', 'mise'] as const) {
        const name = from[key];
        if (name !== undefined) {
            named.push(packaged(key, [name]));
        }
    }
    if (from.pkg !== undefined) {
        named.push({ ...packaged('pkg', []), pkg: from.pkg });
    }
    named.push(...(from.script ?? []).map(scripted));
    return named;
}

// invariant: a way is for a system when it names none, names that system, or names a family it belongs to.
export function fits(method: Method, system: System): boolean {
    if (method.os !== undefined) {
        return method.os === system.os;
    }
    if (method.family !== undefined) {
        return system.families.includes(method.family);
    }
    return true;
}

// value: the way of a method: the key of its manager.
export function way(method: Method): string {
    return method.manager;
}

// value: whether a way is one of Homebrew's, a cask or a formula.
export function brewed(given: string): boolean {
    return given === 'cask' || given === 'brew';
}

// invariant: a method installs as root when its app or it says `needs: sudo`, or when its manager installs as root
// (apt); its steps are then admin steps.
export function root(given: App, how: Pick<Method, 'manager' | 'needs'>): boolean {
    return (
        (given.needs ?? []).includes(sudo.value) ||
        (how.needs ?? []).includes(sudo.value) ||
        providerOf(how.manager)?.can.root === 'install'
    );
}

// invariant: the managers a plugin brings once its app is installed, by the keys of `from:` they answer to.
export function managersOf(manifest: Manifest | undefined): readonly string[] {
    return manifest?.manager?.keys ?? [];
}

// value: whether every system a manager runs on holds it: a script's shell, macOS's `installer`.
export function always(given: string): boolean {
    return providerOf(given)?.always === true;
}

// invariant: what the chosen method requires besides the plugin's own `requires`: the plugin that brings its
// manager, when the machine does not already hold it. A manager the system gives (apt on Debian) or one every system
// holds (a script, macOS's `installer`) requires nothing; the plugins are the Library's, by name, and of several that bring the manager, the one `holder` picks
// brings it, as the setting brick picks the plugin of a setting.
export function brings(
    method: Method,
    system: System,
    library: ReadonlyMap<string, Manifest>,
): readonly string[] {
    const given = way(method);
    if (always(given) || system.ways.includes(given)) {
        return [];
    }
    const giving = holder(library, (manifest) => managersOf(manifest).includes(given));
    return giving === undefined ? [] : [giving];
}

// value: the keys of every manager this build compiles.
export const managerKeys: readonly string[] = [...providers.keys()];

// value: the shell a script runs by: a fetched one's own, else `sh` (plan amendment 203 (a)).
export function shellOf(method: Method): 'bash' | 'sh' {
    return (method.script?.run ?? '') === '' ? (method.script?.shell ?? 'sh') : 'sh';
}

// value: what the step of a script says: a fetched one names its address and the sum of the plugin that names it,
// both known before anything is fetched, so a plan and its install say it alike (plan amendment 150 (c)), and the
// shell it runs by when it is not `sh`, a word of what the owner consents to (plan amendment 203 (a)).
export function scriptedStep(name: string, method: Method, source: string): string {
    const url = method.script?.url ?? '';
    const shell = shellOf(method);
    const by = shell === 'sh' ? '' : ` and run by ${shell}`;
    return (method.script?.run ?? '') === '' && url !== ''
        ? `run the install script of ${name}, fetched from ${url} as the install runs${by}, of the plugin ${source}`
        : `run the install script of ${name}`;
}
