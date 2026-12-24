import { shownAddress } from '../../../../kernel/secret/address.ts';
import { holder } from '../../../../plugin/held.ts';
import type {
    App,
    InstalledIf,
    Manifest,
    Pkg,
    Script,
    Scripted,
} from '../../../../plugin/manifest.ts';
import { restGiven } from './bounded.ts';
import { changeOf } from './lined.ts';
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
// macOS its address; and the words that take back what a script did, when its plugin has some.
export type Method = {
    readonly manager: string;
    readonly names: readonly string[];
    readonly os?: string | undefined;
    readonly family?: string | undefined;
    readonly sudo?: boolean;
    readonly script?: Script;
    readonly installedIf?: InstalledIf | undefined;
    readonly removal?: string | undefined;
    readonly pkg?: Pkg;
};

function scripted(entry: Scripted): Method {
    const { family, from, os, run, shell, sudo, url } = entry;
    return {
        family,
        installedIf: entry['installed-if'],
        manager: 'script',
        names: [],
        os,
        removal: entry.removal,
        ...(sudo === undefined ? {} : { sudo }),
        script: {
            ...(from === undefined ? {} : { from }),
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

// value: every way an app names under `install:`, one per package manager and one per script, in the registry's order:
// the order `install:` is written in means nothing.
export function entries(app: App): readonly Method[] {
    const install = app.install ?? {};
    const named: Method[] = [];
    if (install.apt !== undefined) {
        named.push(packaged('apt', install.apt));
    }
    for (const key of ['brew', 'cask', 'mas', 'bun', 'uv', 'mise'] as const) {
        const name = install[key];
        if (name !== undefined) {
            named.push(packaged(key, [name]));
        }
    }
    if (install.pkg !== undefined) {
        named.push({ ...packaged('pkg', []), pkg: install.pkg });
    }
    named.push(...(install.script ?? []).map(scripted));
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

// value: the sign a script leaves on a machine, a path or a command, as a person reads it; none for a probe.
export function signOf({ installedIf }: Method): string | undefined {
    const { command, path } = installedIf ?? {};
    if (path !== undefined) {
        return path.join(' or ');
    }
    return command === undefined ? undefined : `the command ${command}`;
}

// value: the way of a method: the key of its manager.
export function way(method: Method): string {
    return method.manager;
}

// value: whether a way is one of Homebrew's, a cask or a formula.
export function brewed(given: string): boolean {
    return given === 'cask' || given === 'brew';
}

// invariant: a method installs as root when its app or it says it runs as an administrator (`sudo: true`), or when its manager installs as root
// (apt); its steps are then admin steps.
export function root(given: App, how: Pick<Method, 'manager' | 'sudo'>): boolean {
    return (
        given.sudo === true || how.sudo === true || providerOf(how.manager)?.can.root === 'install'
    );
}

// invariant: the managers a plugin brings once its app is installed, by the keys of `install:` they answer to.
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

// invariant: the direct plan digest covers the displayed steps. A hidden part of the address
// that changed is a change of the source sum. Include the whole source sum and every line, for an inline installer as for a file.
export function scriptedStep(name: string, method: Method, source: string): string {
    const { from, run, url } = method.script ?? {};
    if (from !== undefined && run !== undefined) {
        return [
            `run the install script of ${name} from ${from}, of the plugin ${source}:`,
            ...changeOf('', run),
        ].join('\n');
    }
    const shell = shellOf(method);
    const by = shell === 'sh' ? '' : ` and run by ${shell}`;
    return url === undefined
        ? [
              `run the install script of ${name}:`,
              `inline command from plugin ${source}:`,
              ...changeOf('', `${(run ?? '').replace(/\n$/u, '')}\n`),
          ].join('\n')
        : `run the install script of ${name}, fetched from ${shownAddress(url)} as the install runs${by}, of the plugin ${source}${restGiven(url)}`;
}

// invariant: a removal shows every line it runs, as an install does.
export function removalStep(name: string, removal: string): string {
    return [`run the removal script of ${name}:`, ...changeOf('', removal)].join('\n');
}
