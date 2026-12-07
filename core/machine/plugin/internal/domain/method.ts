import { holder } from '../../../../plugin/held.ts';
import type { App, Manifest, Method } from '../../../../plugin/manifest.ts';
import { noMethod } from '../../contract/modes.ts';

// value: what the plan reads of the machine to choose a method: its system, the families it belongs to, and the
// ways it already has, as the programs it holds give them (apt-get gives `apt`).
export type System = {
    readonly os: string;
    readonly families: readonly string[];
    readonly ways: readonly string[];
};

// invariant: the method of an app on a system is the first of its methods written for that system, by `os` or by a
// family it belongs to; an app with none for it is refused, named.
export function choose(name: string, app: App, system: System): Method {
    const found = app.methods.find(
        (method) =>
            method.os === 'any' ||
            (method.os !== undefined && method.os === system.os) ||
            (method.family !== undefined && system.families.includes(method.family)),
    );
    if (found === undefined) {
        throw noMethod.of(`${name} on ${system.os}`);
    }
    return found;
}

// value: the way of a method, as a manifest writes it.
export function way(method: Method): string {
    if ((method.apt ?? []).length > 0) {
        return 'apt';
    }
    if ((method.cask ?? '') !== '') {
        return 'cask';
    }
    if ((method.formula ?? '') !== '') {
        return 'formula';
    }
    if ((method.bun ?? '') !== '') {
        return 'bun';
    }
    if (method.script !== undefined) {
        return 'script';
    }
    return 'path';
}

// value: whether a way is one of Homebrew's, a cask or a formula.
export function brewed(given: string): boolean {
    return given === 'cask' || given === 'formula';
}

// invariant: what the chosen method requires besides the plugin's own `requires`: the plugin whose app gives its way,
// when the machine does not already have that way. A way the system gives (apt on Debian, a script, the folders it
// holds) requires nothing; the plugins are the Library's, by name, and of several that give the way, the one `holder`
// picks gives it, as the setting brick picks the plugin of a setting.
export function brings(
    method: Method,
    system: System,
    library: ReadonlyMap<string, Manifest>,
): readonly string[] {
    const given = way(method);
    if (given === 'script' || given === 'path' || system.ways.includes(given)) {
        return [];
    }
    const giving = holder(library, (manifest) =>
        (manifest.app?.installs ?? []).some((one) => one === given),
    );
    return giving === undefined ? [] : [giving];
}

// value: the shell a script runs by: a fetched one's own, else `sh` (plan amendment 203 (a)).
export function shellOf(method: Method): 'bash' | 'sh' {
    return (method.script?.run ?? '') === '' ? (method.script?.shell ?? 'sh') : 'sh';
}

// value: what the step of a script says: a fetched one names its address and the sum of the plugin that names it,
// both known before anything is fetched, so a plan and its install say it alike (plan amendment 150 (c)), and the
// shell it runs by when it is not `sh`, a word of what the owner consents to (plan amendment 203 (a)).
export function scripted(name: string, method: Method, source: string): string {
    const url = method.script?.url ?? '';
    const shell = shellOf(method);
    const by = shell === 'sh' ? '' : ` and run by ${shell}`;
    return (method.script?.run ?? '') === '' && url !== ''
        ? `run the install script of ${name}, fetched from ${url} as the install runs${by}, of the plugin ${source}`
        : `run the install script of ${name}`;
}
