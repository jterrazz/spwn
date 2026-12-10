import { writesUnknown, writes as writing } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { root } from '../../../../plugin/manifest.ts';
import type { App, Method, Script } from '../../../../plugin/manifest.ts';
import { noSuchPackage } from '../../contract/modes.ts';
import { brewed, scripted, shellOf, way } from './method.ts';

// invariant: every step of Homebrew, an install, an upgrade or an uninstall, a cask's or a formula's, runs with
// Homebrew's own refresh off, so it installs from the metadata Homebrew last answered, the version the plan showed, and
// never one a refresh before the install moved it to (plan amendment 109); and with its autoremove off
// (`HOMEBREW_NO_AUTOREMOVE`), which both `brew uninstall` and the periodic `brew cleanup` an install or an upgrade runs
// once it is due read (Homebrew 7.0.19, `cmd/uninstall.rb:168`, `install.rb:351`, `cleanup.rb:466`): a step takes the
// name its record holds and never a keg Homebrew poured for another that no formula needs any more, as apt's removal
// never removes what its packages pulled in.
const unrefreshed = ['env', 'HOMEBREW_NO_AUTO_UPDATE=1', 'HOMEBREW_NO_AUTOREMOVE=1'];

// value: the manager a way is known by to the owner, as `--manager` and `--to` name it.
export function manager(given: string): string {
    return brewed(given) ? 'brew' : given;
}

// value: the names a method asks of its manager, which an install record keeps; none for a way that keeps no
// record, whose install the owner alone may take back.
export function names(method: Method): readonly string[] {
    switch (way(method)) {
        case 'apt': {
            return [...(method.apt ?? [])];
        }
        case 'cask': {
            return [method.cask ?? ''];
        }
        case 'formula': {
            return [method.formula ?? ''];
        }
        default: {
            return [];
        }
    }
}

// value: every name a method asks of a manager, Bun's included, which keeps no record: the names a manager must hold
// exactly before a step asks it for one.
export function managed(method: Method): readonly string[] {
    const { bun } = method;
    return way(method) === 'bun' && bun !== undefined ? [bun] : names(method);
}

// value: the files a manager writes as it installs, which its steps say: its own folders, never the owner's home.
const writes = new Map<string, readonly string[]>([
    ['apt', ['/usr', '/etc', '/var/lib/dpkg']],
    ['cask', ['/Applications', '/opt/homebrew']],
    ['formula', ['/opt/homebrew']],
    ['bun', ['.bun']],
]);

function written(given: string): readonly string[] {
    return writes.get(given) ?? [];
}

// value: a step that asks Homebrew to install or upgrade one cask or formula, its own refresh off.
function brewing(does: string, verb: string, given: string, pkg: string): Step {
    return writing(does, [...unrefreshed, 'brew', verb, `--${given}`, pkg], ...written(given));
}

// value: the shell a script runs by, named from the root, so no `sh` or `bash` found earlier on a PATH runs in its place
// (plan amendment 204).
const shells = { bash: '/bin/bash', sh: '/bin/sh' } as const;

// value: the most bytes a fetched script's body may hold: Linux takes no word of a command longer than 128 KiB.
export const mostBody = 128 * 1024;

// value: what a script install asked, its record's one name: the address it fetches, or the words it runs.
export function asked(script: Script): string {
    return (script.run ?? '') === '' ? (script.url ?? '') : (script.run ?? '');
}

function rooted(steps: readonly Step[], asRoot: boolean): readonly Step[] {
    return asRoot ? steps.map((step) => step.asRoot()) : steps;
}

// value: what an install's steps are built from besides its method: the body a script fetched, none for every other
// way or for a plan, which fetches nothing; the version its manager holds each name at, as the manager itself
// answered; the sum of the plugin, which names a fetched script beside its address; and, for a plugin a Machinefile's
// key plans again since its file changed, its sum now.
export type Confirmed = {
    readonly body: string;
    readonly held: ReadonlyMap<string, string>;
    readonly source: string;
    readonly changed?: string;
};

// invariant: a step of a plugin planned again since its file changed says so in its words, with the plugin's whole sum
// now, so the digest of a plan names the very bytes a person consents to, a byte that changes no other word included.
function marked(does: string, changed: string | undefined): string {
    return changed === undefined ? does : `${does}; changed since its install, its sum now ${changed}`;
}

// value: the version a manager holds a name at, as it answered; a name it answered no version of is refused, since no
// step may ask a manager for a package at a version the plan did not show.
function versionOf(pkg: string, held: ReadonlyMap<string, string>): string {
    const at = held.get(pkg) ?? '';
    if (at === '') {
        throw noSuchPackage.of(`${pkg}: no version was answered for it`);
    }
    return at;
}

// value: a package as a plan names it: its name, and the version its manager holds it at.
function exact(pkg: string, held: ReadonlyMap<string, string>): string {
    return `${pkg} (${versionOf(pkg, held)})`;
}

// invariant: the steps of an install, one per name its manager is asked, each saying what it may change; a script
// cannot say its writes, so its step says why, and the plan that holds it asks the owner. A script fetched from its
// address runs the very bytes that were fetched and hashed, handed whole to `-c` of the shell its plugin names (`sh`
// or `bash`, plan amendment 203 (a), by `/bin/sh` or `/bin/bash`, plan amendment 204), never piped, never fetched or
// read again. A
// method the manifest marks `needs: sudo` gives admin steps, which run through the one port of root alone. A step
// that asks a manager names the package at the version the manager holds it at, so the plan shows the exact package,
// and asks apt and Bun for that very version (`<name>=<version>`, `<name>@<version>`), so a list refreshed before it
// runs never installs another; Homebrew installs no cask nor formula at a version, and is asked again just before its
// step.
export function installs(
    name: string,
    app: App,
    method: Method,
    confirmed: Confirmed,
): readonly Step[] {
    const { body, changed, held, source } = confirmed;
    const steps: Step[] = [];
    switch (way(method)) {
        case 'apt': {
            for (const pkg of method.apt ?? []) {
                steps.push(
                    writing(
                        marked(`install ${exact(pkg, held)} with apt for ${name}`, changed),
                        ['apt-get', 'install', '-y', '-qq', `${pkg}=${versionOf(pkg, held)}`],
                        ...written('apt'),
                    ),
                );
            }
            break;
        }
        case 'cask':
        case 'formula': {
            const one = way(method);
            const [pkg = ''] = names(method);
            steps.push(
                brewing(
                    marked(`install the ${one} ${exact(pkg, held)} for ${name}`, changed),
                    'install',
                    one,
                    pkg,
                ),
            );
            break;
        }
        case 'bun': {
            const bun = method.bun ?? '';
            steps.push(
                writing(
                    marked(`install ${exact(bun, held)} with bun for ${name}`, changed),
                    ['bun', 'add', '-g', `${bun}@${versionOf(bun, held)}`],
                    ...written('bun'),
                ),
            );
            break;
        }
        case 'script': {
            const run = method.script?.run ?? '';
            steps.push(
                writesUnknown(
                    marked(scripted(name, method, source), changed),
                    [shells[shellOf(method)], '-c', run === '' ? body : run],
                    'it runs a script, whose writes are not declared',
                ),
            );
            break;
        }
        default: {
            break;
        }
    }
    return rooted(steps, root(app, method));
}

// invariant: the step of an install by Bun or Homebrew whose manager an earlier step of the same plan installs, as the
// plan shows it: it names its package, checked once that manager is installed, and runs only as the step `installs`
// builds then, at the version the manager answers just before it (plan amendment 199, EXACT-LATER). apt is always on
// a machine, so its names are always asked at plan time.
export function later(
    name: string,
    app: App,
    method: Method,
    by: { readonly says: string; readonly changed?: string },
): readonly Step[] {
    const checked = `, checked once ${by.says} is installed`;
    const given = way(method);
    if (brewed(given)) {
        const [pkg = ''] = names(method);
        return rooted(
            [
                brewing(
                    marked(`install the ${given} ${pkg} for ${name}${checked}`, by.changed),
                    'install',
                    given,
                    pkg,
                ),
            ],
            root(app, method),
        );
    }
    const pkg = method.bun ?? '';
    return rooted(
        [
            writing(
                marked(`install ${pkg} with bun for ${name}${checked}`, by.changed),
                ['bun', 'add', '-g', pkg],
                ...written('bun'),
            ),
        ],
        root(app, method),
    );
}

// invariant: the step that refreshes apt's lists, first of a plan whose steps ask apt for a name, as root when they
// run as root. It says that each version the plan shows was read from apt's archive when the plan was read, as the
// user and into a folder of the plan's own, so the refresh brings the machine's lists to it: the plan is shown, and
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
    const steps: Step[] = [];
    const { held } = record;
    for (const pkg of record.names) {
        if (way(method) === 'apt') {
            steps.push(
                writing(
                    `update ${exact(pkg, held)} with apt for ${name}`,
                    [
                        'apt-get',
                        'install',
                        '-y',
                        '-qq',
                        '--only-upgrade',
                        `${pkg}=${versionOf(pkg, held)}`,
                    ],
                    ...written('apt'),
                ),
            );
        }
        if (brewed(way(method))) {
            const one = way(method);
            steps.push(
                brewing(`update the ${one} ${exact(pkg, held)} for ${name}`, 'upgrade', one, pkg),
            );
        }
    }
    return rooted(steps, root(app, method));
}

// invariant: a removal runs as root only where the manifest says `needs: sudo`: on the app, or on the method of the
// record's way that asks its manager for the names the record holds. The way alone never makes it an admin step.
export function removesAsRoot(app: App, given: string, held: readonly string[]): boolean {
    const same = (method: Method): boolean => {
        const its = names(method);
        return its.length === held.length && its.every((one, at) => one === held[at]);
    };
    return (
        app.methods.some((method) => way(method) === given && same(method) && root(app, method)) ||
        root(app, {})
    );
}

// invariant: the step of a removal takes the names given and nothing else: no automatic removal of what they pulled
// in ever runs, so what they alone brought stays.
export function removes(
    name: string,
    given: string,
    taken: readonly string[],
    asRoot: boolean,
): readonly Step[] {
    if (taken.length === 0) {
        return [];
    }
    const steps: Step[] = [];
    if (given === 'apt') {
        steps.push(
            writing(
                `remove ${taken.join(', ')} with apt for ${name}`,
                ['apt-get', 'remove', '-y', '-qq', ...taken],
                ...written('apt'),
            ),
        );
    }
    if (brewed(given)) {
        for (const pkg of taken) {
            steps.push(
                writing(
                    `remove the ${given} ${pkg} for ${name}`,
                    [...unrefreshed, 'brew', 'uninstall', `--${given}`, pkg],
                    ...written(given),
                ),
            );
        }
    }
    return rooted(steps, asRoot);
}
