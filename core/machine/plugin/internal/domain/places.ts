import type { Manifest } from '../../../../plugin/manifest.ts';

const home = '~/';
const https = 'https://';

// value: whether a text holds a control letter, NUL among them.
function controlled(text: string): boolean {
    for (let at = 0; at < text.length; at += 1) {
        const code = text.codePointAt(at) ?? 0;
        if (code < 0x20 || code === 0x7f) {
            return true;
        }
    }
    return false;
}

function climbs(part: string): boolean {
    return part === '' || part === '.' || part === '..';
}

// invariant: a file lands below the home of the machine's user, by a path from `~/` that climbs nowhere.
function landsHome(to: string): boolean {
    return to.startsWith(home) && !controlled(to) && !to.slice(home.length).split('/').some(climbs);
}

// invariant: a repository is `owner/name`, neither of them `.` or `..`, so no address built from it climbs.
function repository(repo: string): boolean {
    return !repo.split('/').some(climbs);
}

// invariant: a script is fetched over https alone, from an address with no space and no control letter.
function fetchedSafely(url: string): boolean {
    return (
        url.startsWith(https) && url.length > https.length && !/\s/u.test(url) && !controlled(url)
    );
}

function files(manifest: Manifest): readonly string[] {
    return (manifest.settings ?? [])
        .flatMap((setting) => setting.files ?? [])
        .filter((file) => !landsHome(file.to))
        .map(
            (file) =>
                `its file ${JSON.stringify(file.to)} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`,
        );
}

function skills(manifest: Manifest): readonly string[] {
    return (manifest.skills ?? []).flatMap((skill) =>
        skill.from === undefined || repository(skill.from.repo)
            ? []
            : [
                  `its skill ${skill.name} is taken from ${JSON.stringify(skill.from.repo)}, which is no repository: write it as \`owner/name\`, neither of them \`.\` or \`..\``,
              ],
    );
}

function scripts(manifest: Manifest): readonly string[] {
    return (manifest.app?.methods ?? []).flatMap((method) => {
        const url = method.script?.url;
        return url === undefined || fetchedSafely(url)
            ? []
            : [
                  `its script is fetched from ${JSON.stringify(url)}, which is no address of https: a script is fetched over https alone`,
              ];
    });
}

// invariant: one sentence for each place a manifest names that no plugin may reach: its files, skills, then scripts.
export function unreached(manifest: Manifest): readonly string[] {
    return [...files(manifest), ...skills(manifest), ...scripts(manifest)];
}
