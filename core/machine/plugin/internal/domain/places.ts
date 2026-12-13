import type { File, Manifest, Scripted } from '../../../../plugin/manifest.ts';
import { probes } from './probes.ts';
import { climbs, controlled, quoted } from './written.ts';

const home = '~/';
const https = 'https://';

// invariant: a file lands below the home of the machine's user, by a path from `~/` that climbs nowhere.
function landsHome(to: string): boolean {
    return to.startsWith(home) && !controlled(to) && !to.slice(home.length).split('/').some(climbs);
}

// value: the files of the home a shell runs at its start, its login or its logout, and the one its line reader reads.
const started = new Set([
    '.zshrc',
    '.zprofile',
    '.bashrc',
    '.bash_profile',
    '.profile',
    '.zshenv',
    '.zlogin',
    '.bash_login',
    '.zlogout',
    '.bash_logout',
    '.inputrc',
]);

// invariant: a file never lands where the machine runs or trusts what it finds: `~/.ssh/`, a file a shell reads at
// its start, its login or its logout, `~/.inputrc`, `~/Library/LaunchAgents/`, `~/Library/LaunchDaemons/`,
// `~/.local/bin/`, or any folder named `bin`. The path is read in lower case, since the file system of a Mac is.
function trusted(to: string): boolean {
    const parts = to.slice(home.length).toLowerCase().split('/');
    const [first = '', second = ''] = parts;
    return (
        first === '.ssh' ||
        (parts.length === 1 && started.has(first)) ||
        (first === 'library' && (second === 'launchagents' || second === 'launchdaemons')) ||
        (first === '.local' && second === 'bin') ||
        parts.slice(0, -1).includes('bin')
    );
}

// invariant: a file is taken from the store's folder of files, by a path relative to it that climbs nowhere: never
// from the root, never from a home, never with a control letter.
function insideStore(from: string): boolean {
    return (
        !from.startsWith('/') &&
        !from.startsWith('~') &&
        !controlled(from) &&
        !from.split('/').some(climbs)
    );
}

// invariant: a repository is `owner/name`, neither of them `.` or `..`, so no address built from it climbs.
function repository(repo: string): boolean {
    return !repo.split('/').some(climbs);
}

// invariant: a script is fetched over https alone, from an address with no space, no control letter and no user or
// password before its host.
function fetchedSafely(url: string): boolean {
    const authority = url.slice(https.length).split(/[/?#]/u)[0] ?? '';
    return (
        url.startsWith(https) &&
        authority !== '' &&
        !authority.includes('@') &&
        !/\s/u.test(url) &&
        !controlled(url)
    );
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
        default: {
            return true;
        }
    }
}

function fileSaid(file: File): readonly string[] {
    const said: string[] = [];
    if (!landsHome(file.to)) {
        said.push(
            `its file ${quoted(file.to)} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`,
        );
    } else if (trusted(file.to)) {
        said.push(
            `its file ${quoted(file.to)} lands where the machine runs or trusts what it finds: a file never lands in \`~/.ssh/\`, a file a shell reads at its start, its login or its logout, \`~/.inputrc\`, \`~/Library/LaunchAgents/\`, \`~/Library/LaunchDaemons/\` or a folder named \`bin\``,
        );
    }
    if (!insideStore(file.from)) {
        said.push(
            `its file is taken from ${quoted(file.from)}, which is no path inside the store's folder: a file is taken by a path relative to it that climbs nowhere`,
        );
    }
    return said;
}

function files(manifest: Manifest): readonly string[] {
    return (manifest.settings ?? []).flatMap((setting) => setting.files ?? []).flatMap(fileSaid);
}

function skills(manifest: Manifest): readonly string[] {
    return (manifest.skills ?? []).flatMap((skill) => {
        const { from } = skill;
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

// invariant: a server is reached over https alone, from an address with no user or password before its host, and its
// words hold no control letter; its secrets are named once each, by the variable that holds them.
function servers(manifest: Manifest): readonly string[] {
    return (manifest.mcp ?? []).flatMap((server) => {
        const said: string[] = [];
        if (server.url !== undefined && !fetchedSafely(server.url)) {
            said.push(
                `its server ${server.name} is reached at ${quoted(server.url)}, which is no plain address of https: a server is reached over https alone, with no space, no control letter and no user or password before its host`,
            );
        }
        if ((server.args ?? []).some(controlled)) {
            said.push(
                `its server ${server.name} is started with a word that holds a control letter`,
            );
        }
        const envs = (server.secrets ?? []).map((secret) => secret.env);
        if (envs.some((env, at) => envs.indexOf(env) !== at)) {
            said.push(`its server ${server.name} names one variable for two secrets`);
        }
        return said;
    });
}

function scriptSaid(script: Scripted): readonly string[] {
    const { run, shell, url } = script;
    const said =
        url === undefined || fetchedSafely(url)
            ? []
            : [
                  `its script is fetched from ${quoted(url)}, which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host`,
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
    const listed = manifest.app?.from?.script ?? [];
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
    const from = manifest.app?.from ?? {};
    const said = (from.apt ?? [])
        .filter((name) => !packaged(name))
        .map(
            (name) =>
                `its app asks apt for ${quoted(name)}, which is no name of one package: a package is named by lower-case letters, digits and \`+.-\`, from a letter or a digit to a letter, a digit or \`+\`, never an option, a path, a \`.deb\`, a version, a release, an architecture, a removal or a pattern`,
        );
    const { brew, bun, cask, uv } = from;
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
        ...files(manifest),
        ...skills(manifest),
        ...servers(manifest),
        ...scripts(manifest),
        ...managed(manifest),
        ...probes(manifest),
    ];
}
