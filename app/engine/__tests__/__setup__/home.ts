import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';

// value: what a path of a home is, read to the byte without following a link: its kind and mode, its time of change
// for what is no folder, and the sum of its content for a file.
export function inventory(home: string): ReadonlyMap<string, string> {
    const all = new Map<string, string>();
    const walk = (at: string): void => {
        const stat = lstatSync(at);
        const sum = stat.isFile() ? createHash('sha256').update(readFileSync(at)).digest('hex') : '';
        const changed = stat.isDirectory() ? '' : String(stat.mtimeMs);
        all.set(relative(home, at), `${String(stat.mode)} ${changed} ${sum}`);
        if (stat.isDirectory()) {
            for (const name of readdirSync(at)) {
                walk(join(at, name));
            }
        }
    };
    walk(home);
    return all;
}

// value: what moved in a home between two inventories, sorted: a path taken before that is gone or changed, or a new
// path the proof did not allow.
export function moved(
    before: ReadonlyMap<string, string>,
    after: ReadonlyMap<string, string>,
    allowed: (name: string) => boolean = () => false,
): readonly string[] {
    const gone = [...before].flatMap(([name, was]) => {
        const now = after.get(name);
        if (now === undefined) {
            return [`${name}: removed`];
        }
        return now === was ? [] : [`${name}: changed`];
    });
    const made = [...after.keys()].flatMap((name) =>
        before.has(name) || allowed(name) ? [] : [`${name}: written`],
    );
    return [...gone, ...made].toSorted();
}

// value: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes; the
// caller removes it.
export function homedUnder(homes: string[]): string {
    const home = realpathSync(mkdtempSync('/tmp/p'));
    homes.push(home);
    return home;
}
