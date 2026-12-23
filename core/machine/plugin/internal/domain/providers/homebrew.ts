import { writes } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Asking, Dry, Dumped, Exact, Moved, Provider } from '../../../contract/provider.ts';
import { env } from '../pathed.ts';
import { saidInC } from '../spoken.ts';
import { exactly, held, lines, printed, text } from './read.ts';

// invariant: every step of Homebrew, an install, an upgrade or an uninstall, a cask's or a formula's, runs with
// Homebrew's own refresh off, so it installs from the metadata Homebrew last answered, the version the plan showed, and
// never one a refresh before the install moved it to (plan amendment 109); and with its autoremove off
// (`HOMEBREW_NO_AUTOREMOVE`), which both `brew uninstall` and the periodic `brew cleanup` an install or an upgrade runs
// once it is due read (Homebrew 7.0.19, `cmd/uninstall.rb:168`, `install.rb:351`, `cleanup.rb:466`): a step takes the
// name its record holds and never a keg Homebrew poured for another that no formula needs any more, as apt's removal
// never removes what its packages pulled in.
const unrefreshed = [env, 'HOMEBREW_NO_AUTO_UPDATE=1', 'HOMEBREW_NO_AUTOREMOVE=1'];

// value: one step that asks Homebrew to install or upgrade one cask or formula, its own refresh off.
function brewing(does: string, verb: string, kind: Kind, pkg: string): Step {
    const words = [...unrefreshed, 'brew', verb, `--${kind.one}`, pkg];
    return writes(does, saidInC(words), ...kind.written);
}

// value: the version Homebrew holds a cask at, when it answers exactly one cask whose full token is that very name:
// a cask renamed answers its new token, and one of another tap the full token `owner/tap/cask`.
function caskHolds(name: string, output: string): string {
    const casks: unknown = Reflect.get(printed(output) ?? {}, 'casks');
    const listed: readonly unknown[] = Array.isArray(casks) ? casks : [];
    const one = listed.length === 1 ? held(listed[0]) : undefined;
    return text(one, 'full_token') === name ? text(one, 'version') : '';
}

// invariant: a cask shipped as an installer package of macOS (an artifact `pkg` in what Homebrew answers of it) is
// installed by Homebrew reaching root by itself, so its admin command is neither named in the plan nor authorized once by
// it (RECONCILED U13, R2): the answer says so, and a plan on This Mac refuses it until a way is proved.
function caskClimbs(output: string): boolean {
    const casks: unknown = Reflect.get(printed(output) ?? {}, 'casks');
    const listed: readonly unknown[] = Array.isArray(casks) ? casks : [];
    return listed.some((one) => {
        const artifacts: unknown = Reflect.get(held(one) ?? {}, 'artifacts');
        return (
            Array.isArray(artifacts) &&
            artifacts.some((artifact) => Reflect.has(held(artifact) ?? {}, 'pkg'))
        );
    });
}

// value: what one `brew info` of several names answers of one kind, by the full name or token of each it lists and
// the version that kind says, as `holds` reads one: a name it lists otherwise, an alias or an old name, is left out.
function listedOf(
    output: string,
    of: { readonly list: string; readonly name: string; readonly version: (one: object) => string },
): ReadonlyMap<string, string> {
    const listed: unknown = Reflect.get(printed(output) ?? {}, of.list);
    const found = new Map<string, string>();
    for (const each of Array.isArray(listed) ? listed : []) {
        const one = held(each);
        const name = text(one, of.name);
        if (one !== undefined && name !== '' && !found.has(name)) {
            found.set(name, of.version(one));
        }
    }
    return found;
}

// value: what one `brew info` of several names answers of one kind, parted by the full name of each it lists.
function apartBy(
    list: string,
    field: string,
): (names: readonly string[], output: string) => ReadonlyMap<string, string> {
    return (names, output) => {
        const listed: unknown = Reflect.get(printed(output) ?? {}, list);
        const all: readonly unknown[] = Array.isArray(listed) ? listed : [];
        return new Map(
            names.flatMap((name) => {
                const mine = all.filter((one) => text(held(one), field) === name);
                return mine.length === 1 ? [[name, JSON.stringify({ [list]: mine })] as const] : [];
            }),
        );
    };
}

// value: the versions Homebrew holds several casks or formulae at, read from one `brew info` of them all.
function newestOf(
    kind: 'cask' | 'formula',
): (names: readonly string[], output: string) => ReadonlyMap<string, string> {
    return (names, output) => {
        const listed =
            kind === 'cask'
                ? listedOf(output, {
                      list: 'casks',
                      name: 'full_token',
                      version: (one) => text(one, 'version'),
                  })
                : listedOf(output, {
                      list: 'formulae',
                      name: 'full_name',
                      version: (one) => text(held(Reflect.get(one, 'versions')), 'stable'),
                  });
        return new Map(
            names.flatMap((name) => {
                const at = listed.get(name);
                return at === undefined || at === '' ? [] : [[name, at] as const];
            }),
        );
    };
}

// value: the stable version Homebrew holds a formula at, when it answers exactly one formula whose full name is that
// very name: an alias answers the formula it stands for, an old name the new one, and one of another tap the full name
// `owner/tap/formula`.
function formulaHolds(name: string, output: string): string {
    const formulae: unknown = Reflect.get(printed(output) ?? {}, 'formulae');
    const listed: readonly unknown[] = Array.isArray(formulae) ? formulae : [];
    const one = listed.length === 1 ? held(listed[0]) : undefined;
    const versions = one === undefined ? undefined : held(Reflect.get(one, 'versions'));
    return text(one, 'full_name') === name ? text(versions, 'stable') : '';
}

// invariant: what Homebrew holds that its owner asked for is what `brew bundle dump` writes of one kind, to its output
// and to no file (`--file=-`), its refresh off: a line `brew "<name>"` per formula installed on request, never one
// poured for another, and a line `cask "<token>"` per cask; whatever follows the name on its line, and every other
// line, is left. A Brewfile names no version.
function bundled(word: string): (output: string) => readonly Dumped[] {
    const entry = new RegExp(`^${word} "(?<name>[^"]+)"`, 'u');
    return (output) =>
        lines(output).flatMap((line) => {
            const name = entry.exec(line)?.groups?.name;
            return name === undefined ? [] : [{ name }];
        });
}

// value: one of Homebrew's two managers: the key of `install:`, the word Homebrew's options name it by, the folders its
// steps write, how its answer reads, and its rank.
type Kind = {
    readonly key: string;
    readonly one: string;
    readonly written: readonly string[];
    readonly apart: (names: readonly string[], output: string) => ReadonlyMap<string, string>;
    readonly holds: (name: string, output: string) => string;
    readonly climbs?: (output: string) => boolean;
    readonly rank: number;
};

// value: how Homebrew is asked of one name, and what an answer of several says of each.
function askedAlone({ apart, climbs, holds, one }: Kind): Asking {
    return {
        apart,
        asks: (name) => ['brew', 'info', `--${one}`, '--json=v2', name],
        climbs,
        holds,
    };
}

// value: what Homebrew says it would replace (`--dry-run`): a line `<name> <there> -> <to come>` for each package it was
// asked for, for what they need and for what needs them. It may leave one of the last where it is.
function moves(output: string): readonly Moved[] {
    return lines(output).flatMap((line) => {
        const { from, name, to } =
            /^(?<name>\S+) (?<from>\S+) -> (?<to>\S+)/u.exec(line)?.groups ?? {};
        return name === undefined || from === undefined || to === undefined
            ? []
            : [{ from, name, to }];
    });
}

// value: the formulae asked that bring Homebrew's own Node: a heading names each beside how many it needs, and the lines
// below it name them, one or several a line, each with its version or without (Homebrew 5.0.0 and 7.0.22, read
// 2026-12-23).
function bringNode(output: string): readonly string[] {
    return output.split(/^==> /mu).flatMap((part) => {
        const [heading = '', ...below] = part.split('\n');
        const name = /^Would install \d+ dependenc(?:y|ies) for (?<name>\S+):/u.exec(heading)
            ?.groups?.name;
        const node = below
            .join(' ')
            .split(/\s+/u)
            .some((one) => /^node(?:@\d+)?$/u.test(one));
        return name !== undefined && node ? [name] : [];
    });
}

function dryOf(one: string): Dry {
    return {
        asks: (asked, { update }) => [
            ...unrefreshed,
            'brew',
            update ? 'upgrade' : 'install',
            '--dry-run',
            `--${one}`,
            ...asked.map((each) => each.name),
        ],
        moves,
        node: bringNode,
    };
}

function homebrew(kind: Kind): Provider {
    const { key, one, rank, written } = kind;
    return {
        answers: 'brew',
        can: { batch: false, behind: true, root: 'never', versions: 'latest' },
        detect: ['brew', 'list', `--${one}`],
        dry: dryOf(one),
        dump: {
            asks: [
                env,
                'HOMEBREW_NO_AUTO_UPDATE=1',
                'brew',
                'bundle',
                'dump',
                '--file=-',
                `--${one}`,
            ],
            holds: bundled(key),
        },
        exact: askedAlone(kind),
        newest: {
            asks: (names) => ['brew', 'info', `--${one}`, '--json=v2', ...names],
            holds: newestOf(one === 'cask' ? 'cask' : 'formula'),
        },
        home: 'macos',
        install: ({ pkg, plugin, version }: Exact) =>
            brewing(
                `install the ${one} ${exactly(pkg, version)} for ${plugin}`,
                'install',
                kind,
                pkg,
            ),
        key,
        later: (pkg, plugin, checked) =>
            brewing(`install the ${one} ${pkg} for ${plugin}${checked}`, 'install', kind, pkg),
        one,
        rank,
        records: true,
        remove: (pkgs, plugin) =>
            pkgs.map((pkg) =>
                writes(
                    `remove the ${one} ${pkg} for ${plugin}`,
                    [...unrefreshed, 'brew', 'uninstall', `--${one}`, pkg],
                    ...written,
                ),
            ),
        runs: { os: ['macos'] },
        says: 'Homebrew',
        update: ({ pkg, plugin, version }: Exact) =>
            brewing(
                `update the ${one} ${exactly(pkg, version)} for ${plugin}`,
                'upgrade',
                kind,
                pkg,
            ),
        writes: written,
    };
}

// value: Homebrew's formulae, the home manager of a Mac: it installs no version but the one it last answered, so it
// is asked again just before each step.
export const brew: Provider = homebrew({
    apart: apartBy('formulae', 'full_name'),
    holds: formulaHolds,
    key: 'brew',
    one: 'formula',
    rank: 10,
    written: ['/opt/homebrew'],
});

// value: Homebrew's casks, the apps of a Mac, ranked after its formulae for an item both name.
export const cask: Provider = homebrew({
    apart: apartBy('casks', 'full_token'),
    holds: caskHolds,
    climbs: caskClimbs,
    key: 'cask',
    one: 'cask',
    rank: 11,
    written: ['/Applications', '/opt/homebrew'],
});
