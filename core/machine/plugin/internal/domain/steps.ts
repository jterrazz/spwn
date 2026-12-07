import { writesUnknown, writes as writing } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { root } from '../../../../plugin/manifest.ts';
import type { App, Method, Script } from '../../../../plugin/manifest.ts';
import { noSuchPackage } from '../../contract/modes.ts';
import { brewed, way } from './method.ts';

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
// answered; and the sum of the plugin, which names a fetched script beside its address.
export type Confirmed = {
    readonly body: string;
    readonly held: ReadonlyMap<string, string>;
    readonly source: string;
};

// value: what the step of a script says: a fetched one names its address and the sum of the plugin that names it,
// both known before anything is fetched, so a plan and its install say it alike (plan amendment 150 (c)).
function scripted(name: string, method: Method, source: string): string {
    const url = method.script?.url ?? '';
    return (method.script?.run ?? '') === '' && url !== ''
        ? `run the install script of ${name}, fetched from ${url} as the install runs, of the plugin ${source}`
        : `run the install script of ${name}`;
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
// address runs the very bytes that were fetched and hashed, handed to `sh -c` whole, never fetched or read again. A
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
    const { body, held, source } = confirmed;
    const steps: Step[] = [];
    switch (way(method)) {
        case 'apt': {
            for (const pkg of method.apt ?? []) {
                steps.push(
                    writing(
                        `install ${exact(pkg, held)} with apt for ${name}`,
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
                brewing(`install the ${one} ${exact(pkg, held)} for ${name}`, 'install', one, pkg),
            );
            break;
        }
        case 'bun': {
            const bun = method.bun ?? '';
            steps.push(
                writing(
                    `install ${exact(bun, held)} with bun for ${name}`,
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
                    scripted(name, method, source),
                    ['sh', '-c', run === '' ? body : run],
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

// value: what the manager says a removal would take, read as the user first; none for a way that simulates nothing.
export function simulation(given: string, taken: readonly string[]): readonly string[] {
    return given === 'apt' && taken.length > 0 ? ['apt-get', '-s', 'remove', ...taken] : [];
}

// value: what a formula's removal asks Homebrew first, as the user: which formulae and casks the machine holds need
// the formula it takes (`brew uses --installed`); nothing for every other way.
export function users(given: string, taken: readonly string[]): readonly string[] {
    return given === 'formula' && taken.length === 1 ? ['brew', 'uses', '--installed', ...taken] : [];
}

// value: the formulae and casks `brew uses --installed` answered, one a line; a line that is no name, a warning
// Homebrew printed, is none.
export function needing(answered: string): readonly string[] {
    return answered
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => /^[\w@+.-]+$/u.test(line));
}

// invariant: a removal never widens: every program the simulation would remove that is not one of the names is
// named, and one named refuses the removal before anything runs.
export function widened(simulated: string, taken: readonly string[]): readonly string[] {
    const wider: string[] = [];
    for (const line of simulated.split('\n')) {
        const fields = line.split(/\s+/u).filter((one) => one !== '');
        const named = fields[1];
        if (
            fields[0] === 'Remv' &&
            named !== undefined &&
            !taken.includes(named) &&
            !wider.includes(named)
        ) {
            wider.push(named);
        }
    }
    return wider;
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
