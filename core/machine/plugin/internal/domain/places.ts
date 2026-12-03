import type { File, Manifest, Method } from '../../../../plugin/manifest.ts';

const home = '~/';
const https = 'https://';

// value: whether one letter is a control letter: C0 with NUL, DEL, C1, or a line or paragraph separator.
function control(code: number): boolean {
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x20_28 || code === 0x20_29;
}

function controlled(text: string): boolean {
    for (let at = 0; at < text.length; at += 1) {
        if (control(text.codePointAt(at) ?? 0)) {
            return true;
        }
    }
    return false;
}

// value: a text as a sentence quotes it, every control letter JSON leaves as it is written as its escape.
function quoted(text: string): string {
    const json = JSON.stringify(text);
    let said = '';
    for (let at = 0; at < json.length; at += 1) {
        const code = json.codePointAt(at) ?? 0;
        said += control(code) ? `\\u${code.toString(16).padStart(4, '0')}` : json.charAt(at);
    }
    return said;
}

function climbs(part: string): boolean {
    return part === '' || part === '.' || part === '..';
}

// invariant: a file lands below the home of the machine's user, by a path from `~/` that climbs nowhere.
function landsHome(to: string): boolean {
    return to.startsWith(home) && !controlled(to) && !to.slice(home.length).split('/').some(climbs);
}

// value: the shell start files of the home, which a shell runs at its start or login.
const started = new Set(['.zshrc', '.zprofile', '.bashrc', '.bash_profile', '.profile', '.zshenv']);

// invariant: a file never lands where the machine runs or trusts what it finds: `~/.ssh/`, a shell start file,
// `~/Library/LaunchAgents/`, `~/Library/LaunchDaemons/`, `~/.local/bin/`, or any folder named `bin`. The path is read
// in lower case, since the file system of a Mac is.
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

// invariant: apt and Homebrew are asked for a package name alone, never an option, a path or a `.deb`.
function packaged(name: string): boolean {
    return /^[a-z0-9][a-z0-9+.@-]*$/u.test(name) && !name.endsWith('.deb');
}

// invariant: Bun is asked for a name of the registry alone, `name` or `@scope/name`, never an address or a path.
function registered(name: string): boolean {
    return /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/u.test(name);
}

function fileSaid(file: File): readonly string[] {
    const said: string[] = [];
    if (!landsHome(file.to)) {
        said.push(
            `its file ${quoted(file.to)} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`,
        );
    } else if (trusted(file.to)) {
        said.push(
            `its file ${quoted(file.to)} lands where the machine runs or trusts what it finds: a file never lands in \`~/.ssh/\`, a shell start file, \`~/Library/LaunchAgents/\`, \`~/Library/LaunchDaemons/\` or a folder named \`bin\``,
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
    return (manifest.skills ?? []).flatMap((skill) =>
        skill.from === undefined || repository(skill.from.repo)
            ? []
            : [
                  `its skill ${skill.name} is taken from ${quoted(skill.from.repo)}, which is no repository: write it as \`owner/name\`, neither of them \`.\` or \`..\``,
              ],
    );
}

function scripts(manifest: Manifest): readonly string[] {
    return (manifest.app?.methods ?? []).flatMap((method) => {
        const url = method.script?.url;
        return url === undefined || fetchedSafely(url)
            ? []
            : [
                  `its script is fetched from ${quoted(url)}, which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host`,
              ];
    });
}

function namesSaid(method: Method): readonly string[] {
    const packages = [
        ...(method.apt ?? []).map((name) => ['apt', name] as const),
        ...(method.cask === undefined ? [] : [['Homebrew', method.cask] as const]),
    ];
    const said = packages
        .filter(([, name]) => !packaged(name))
        .map(
            ([manager, name]) =>
                `its method asks ${manager} for ${quoted(name)}, which is no package name: a package is named by lower-case letters, digits and \`+.@-\`, never an option, a path or a \`.deb\``,
        );
    const { bun } = method;
    if (bun !== undefined && !registered(bun)) {
        said.push(
            `its method asks Bun for ${quoted(bun)}, which is no name of the registry: a package of the registry is named \`name\` or \`@scope/name\`, never an address or a path`,
        );
    }
    return said;
}

function managed(manifest: Manifest): readonly string[] {
    return (manifest.app?.methods ?? []).flatMap(namesSaid);
}

// invariant: one sentence for each place a manifest names that no plugin may reach, its manager names included.
export function unreached(manifest: Manifest): readonly string[] {
    return [...files(manifest), ...skills(manifest), ...scripts(manifest), ...managed(manifest)];
}
