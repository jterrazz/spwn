import { readFileSync, realpathSync } from 'node:fs';

// value: the types of file system a cell keeps in memory: its overlay root and its tmpfs. A folder a test holds is
// never on one, since renames and hard links there answer as no guest's disk does.
const unreal = new Set(['overlay', 'tmpfs']);

// value: a place as /proc/self/mountinfo writes it, its spaces and signs escaped by three octal digits.
const unescaped = (place: string): string =>
    place.replaceAll(/\\(?<digits>[0-7]{3})/gu, (_all, digits: string) =>
        String.fromCodePoint(Number.parseInt(digits, 8)),
    );

// value: the type of the mount that holds a path, in a table of /proc/self/mountinfo: the longest place that leads
// to it, the last mounted when two stand at the same place.
export function mounted(table: string, path: string): string {
    let found = { place: '', type: 'none' };
    for (const line of table.split('\n')) {
        const [left, right] = line.split(' - ');
        const place = unescaped(left?.split(' ')[4] ?? '');
        const type = right?.split(' ')[0] ?? 'none';
        const leads = place === '/' || path === place || path.startsWith(`${place}/`);
        if (place !== '' && leads && place.length >= found.place.length) {
            found = { place, type };
        }
    }
    return found.type;
}

// invariant: the bind check: a folder a test holds is handed back only when a real file system holds it; on the
// overlay or a tmpfs it is refused with the sentence that says where to take one.
export function realFolder(path: string): string {
    const resolved = realpathSync(path);
    const type = mounted(readFileSync('/proc/self/mountinfo', 'utf8'), resolved);
    if (unreal.has(type) || type === 'none') {
        throw new Error(
            `refused: ${path} is on ${type}, and a folder a test holds lives on a real file system: take it from cell.folder()`,
        );
    }
    return resolved;
}
