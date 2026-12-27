import { shownAddress, userPart } from '../../../../kernel/secret/address.ts';
import { sourceOf } from '../../../../plugin/contents.ts';
import type { Manifest, Scripted } from '../../../../plugin/manifest.ts';
import { filesSaid, insideStore } from './landed.ts';
import { probes } from './probes.ts';
import { installSaid, misesName } from './tooled.ts';
import { climbs, fetchedSafely, quoted } from './written.ts';

// invariant: a repository is `owner/name`, neither of them `.` or `..`, so no address built from it climbs.
function repository(repo: string): boolean {
    return !repo.split('/').some(climbs);
}

// invariant: apt is asked for the name of one package alone. apt reads more than a name in a word: a leading `-` is
// an option, a `/` a path or a release, a `.deb` a file, `=` a version, `:` an architecture, a trailing `-` a
// removal, a trailing `^` a task, and `*`, `?`, `~`, `[`, `^`, `$` a pattern. So a name is lower-case letters, digits
// and `+.-`, from a letter or a digit to a letter, a digit or `+`. A `.` and a `+` are kept, since real packages hold
// them (`python3.12`, `g++`), and apt reads them as a pattern, or the last `+` as its mark of an install, only where
// no package of that very name exists: that the manager holds exactly that package is confirmed before any step.
const archive = /^[a-z0-9](?:[a-z0-9+.-]*[a-z0-9+])?$/u;

function packaged(name: string): boolean {
    return archive.test(name) && !name.endsWith('.deb');
}

// invariant: Homebrew is asked for the token of one cask alone: lower-case letters and digits joined by single
// dashes, with at most one `@version` after them. Never an option, a tap (`owner/tap/cask`), a path, an address, a
// file of Ruby or a pattern.
const token = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:@[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/u;

function casked(name: string): boolean {
    return token.test(name);
}

// invariant: the App Store is asked for one app by its id alone: digits, from a digit other than 0, never a name,
// which mas would search.
const appId = /^[1-9]\d{0,15}$/u;

function appStored(name: string): boolean {
    return appId.test(name);
}

// invariant: Homebrew is asked for the name of one formula alone: lower-case letters, digits, `-` and `+`, from a
// letter or a digit to a letter, a digit or `+` (`gtk+3`, `libsigc++`), with at most one `@version` after them
// (`python@3.12`). Never an option, a tap (`owner/tap/formula`, the core's own written whole), a path or a file of
// Ruby, an address, or a pattern: Homebrew reads each of them as more than the name of a formula of its core.
const formulaName = /^[a-z0-9](?:[a-z0-9+-]*[a-z0-9+])?(?:@[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/u;

function formulated(name: string): boolean {
    return formulaName.test(name);
}

const part = '[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?';

// invariant: Bun is asked for the name of one package of the registry alone, `name` or `@scope/name`, each from and
// to a letter or a digit. Bun reads more than a name in a word: `name@1.2.3` a version, `name@tag` a tag,
// `owner/repo` and `github:` a repository, `npm:` another name, an address, a path, and a `.tgz` or a `.tar.gz` an
// archive of the folder it runs in.
const registry = new RegExp(`^(?:@${part}/)?${part}$`, 'u');

function registered(name: string): boolean {
    return registry.test(name) && !name.endsWith('.tgz') && !name.endsWith('.tar.gz');
}

// invariant: uv is asked for the name of one project of the Python index alone: lower-case letters, digits and `._-`,
// from and to a letter or a digit (PEP 508). Never a version, an extra (`[...]`), a marker, a path, an address or an
// archive, each of which uv reads as more than a name.
const project = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/u;

function indexed(name: string): boolean {
    return project.test(name);
}

// value: whether a name is the name of one package for the manager of a way; a way with no manager reads none, so a
// script's record, which holds the address it fetched or the words it ran, is taken as it is.
export function named(way: string, name: string): boolean {
    switch (way) {
        case 'apt': {
            return packaged(name);
        }
        case 'cask': {
            return casked(name);
        }
        case 'brew': {
            return formulated(name);
        }
        case 'bun': {
            return registered(name);
        }
        case 'uv': {
            return indexed(name);
        }
        case 'mise': {
            return misesName(name);
        }
        case 'mas': {
            return appStored(name);
        }
        default: {
            return true;
        }
    }
}

function skills(manifest: Manifest): readonly string[] {
    return (manifest.skills ?? []).flatMap((skill) => {
        const from = sourceOf(skill);
        if (from === undefined) {
            return [];
        }
        return [
            ...(repository(from.repo)
                ? []
                : [
                      `its skill ${skill.name} is taken from ${quoted(from.repo)}, which is no repository: write it as \`owner/name\`, neither of them \`.\` or \`..\``,
                  ]),
            ...(from.path.split('/').some(climbs)
                ? [
                      `its skill ${skill.name} is taken from the folder ${quoted(from.path)}, which climbs: a folder of the repository is named from its root, with no \`.\` or \`..\``,
                  ]
                : []),
        ];
    });
}

// invariant: the servers' file is taken from the store's folder of files, by a path relative to it that climbs
// nowhere, as a setting's file is.
function serversFile(manifest: Manifest): readonly string[] {
    const from = manifest.mcp?.from;
    return from === undefined || insideStore(from)
        ? []
        : [
              `its MCP servers' file is taken from ${quoted(from)}, which is no path inside the store's folder: a file is taken by a path relative to it that climbs nowhere`,
          ];
}

function scriptSaid(script: Scripted): readonly string[] {
    const { from, run, shell, url } = script;
    if (from !== undefined) {
        if (shell !== undefined) {
            return ['a script from a plugin file runs with `/bin/sh` and cannot name a `shell`'];
        }
        const system = script.os ?? script.family;
        if (from !== 'scripts/install.sh' && from !== `scripts/install-${system ?? ''}.sh`) {
            return [`its installer ${quoted(from)} must match the declared os or family`];
        }
    }
    const said =
        url === undefined || fetchedSafely(url)
            ? []
            : [
                  `its script is fetched from ${quoted(shownAddress(url))}${userPart(url)}, which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host`,
              ];
    return run !== undefined && shell !== undefined
        ? [
              ...said,
              `its script written as \`run\` names the shell ${shell}, which only a script fetched from its address takes: a written one runs as \`sh -c\` reads it`,
          ]
        : said;
}

// value: whether two scripts may both be chosen for one system: one that names no system is for every system, two
// that name macOS meet there, and two families of Linux meet on Debian.
function meet(one: Scripted, other: Scripted): boolean {
    const [a, b] = [one.os ?? one.family, other.os ?? other.family];
    return a === undefined || b === undefined || (a === 'macos') === (b === 'macos');
}

function scripts(manifest: Manifest): readonly string[] {
    const listed = manifest.app?.install?.script ?? [];
    const twice = listed.some((one, at) => listed.slice(at + 1).some((other) => meet(one, other)));
    return [
        ...listed.flatMap(scriptSaid),
        ...(twice
            ? [
                  'two of its scripts are for one system: each script names its own, by `os` or by `family`, and one that names none is the only one',
              ]
            : []),
    ];
}

function managed(manifest: Manifest): readonly string[] {
    const from = manifest.app?.install ?? {};
    const said = (from.apt ?? [])
        .filter((name) => !packaged(name))
        .map(
            (name) =>
                `its app asks apt for ${quoted(name)}, which is no name of one package: a package is named by lower-case letters, digits and \`+.-\`, from a letter or a digit to a letter, a digit or \`+\`, never an option, a path, a \`.deb\`, a version, a release, an architecture, a removal or a pattern`,
        );
    const { brew, bun, cask, uv } = from;
    said.push(...installSaid(from));
    if (cask !== undefined && !casked(cask)) {
        said.push(
            `its app asks Homebrew for ${quoted(cask)}, which is no token of one cask: a cask is named by lower-case letters and digits joined by single dashes, with at most one \`@version\` after them, never an option, a tap, a path, an address or a pattern`,
        );
    }
    if (brew !== undefined && !formulated(brew)) {
        said.push(
            `its app asks Homebrew for ${quoted(brew)}, which is no name of one formula: a formula is named by lower-case letters, digits, \`-\` and \`+\`, from a letter or a digit to a letter, a digit or \`+\`, with at most one \`@version\` after them, never an option, a tap, a path, an address or a pattern`,
        );
    }
    if (bun !== undefined && !registered(bun)) {
        said.push(
            `its app asks Bun for ${quoted(bun)}, which is no name of one package of the registry: a package is named \`name\` or \`@scope/name\`, in lower-case letters, digits and \`._-\`, from and to a letter or a digit, never a version, a tag, a repository, an address, a path or an archive`,
        );
    }
    if (uv !== undefined && !indexed(uv)) {
        said.push(
            `its app asks uv for ${quoted(uv)}, which is no name of one project of the Python index: a project is named by lower-case letters, digits and \`._-\`, from and to a letter or a digit, never a version, an extra, a marker, a path, an address or an archive`,
        );
    }
    return said;
}

// invariant: one sentence for each place a manifest names that no plugin may reach, its manager names and the paths
// its probes read included.
export function unreached(manifest: Manifest): readonly string[] {
    return [
        ...filesSaid(manifest),
        ...skills(manifest),
        ...serversFile(manifest),
        ...scripts(manifest),
        ...managed(manifest),
        ...probes(manifest),
    ];
}
