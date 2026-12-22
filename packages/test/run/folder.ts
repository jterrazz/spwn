import {
    appendFileSync,
    existsSync,
    lstatSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

// value: how the folder of a run is named, by the process it belongs to; and the file inside that says a run made it:
// that process on its first line, then the name of each folder made to last as long as the run.
const run = /^t(?<pid>\d+)\.[A-Za-z0-9]{6}$/u;
const mark = '.run';

// value: the longest root a socket's 104 bytes leave room under; a Mac's own temporary folder is past it.
const longest = 24;

// value: a folder that lasts as long as the run, for what a shared setup keeps across the files that import it. Bun
// ends a test run without the `exit` event of its process, and gives a hook of a shared module to the first file
// that imports it alone, so neither can remove it.
export function lastingFolder(name: string): string {
    const folder = heldFolder(`${name}-`);
    const marked = join(tmpdir(), mark);
    if (existsSync(marked)) {
        appendFileSync(marked, `${basename(folder)}\n`);
    }
    return folder;
}

// value: a fresh folder inside the one of the run, read through no link, which the test that asks for it removes. Its
// path is short enough for the socket of an engine opened under it.
export function heldFolder(name: string): string {
    const prefix = join(tmpdir(), name);
    return realpathSync(mkdtempSync(prefix));
}

// value: where the folder of a run stands: the temporary folder this process was handed, or `/tmp` when it is long.
export function rootOf(handed: string): string {
    const root = realpathSync(handed);
    return root.length > longest ? realpathSync('/tmp') : root;
}

// value: the lines of the mark in a folder, none when it holds no mark.
function markedIn(folder: string): readonly string[] {
    const path = join(folder, mark);
    return lstatSync(path, { throwIfNoEntry: false })?.isFile() === true
        ? readFileSync(path, 'utf8').split('\n')
        : [];
}

function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error instanceof Error && 'code' in error && error.code === 'EPERM';
    }
}

// invariant: only the folder of a run whose process is gone, a real folder of this account whose mark names that same
// process, is swept: one a killed run could not remove. A folder that only bears such a name, a run beside this one, or
// another account's, is left as it is.
export function sweep(root: string): readonly string[] {
    const swept: string[] = [];
    for (const name of readdirSync(root)) {
        const pid = Number(run.exec(name)?.groups?.pid ?? '0');
        const at = join(root, name);
        const stat = pid === 0 || alive(pid) ? undefined : lstatSync(at, { throwIfNoEntry: false });
        const own = stat?.isDirectory() === true && stat.uid === process.getuid?.();
        if (own && markedIn(at)[0] === String(pid)) {
            rmSync(at, { force: true, recursive: true });
            swept.push(name);
        }
    }
    return swept;
}

export function opened(root: string): string {
    const folder = mkdtempSync(join(root, `t${String(process.pid)}.`));
    writeFileSync(join(folder, mark), `${String(process.pid)}\n`);
    return folder;
}

// value: what the tests of a run left in its folder, by name, but for what was made to last as long as the run. The
// folder is gone after this.
export function closed(folder: string): readonly string[] {
    const lasting = new Set([mark, ...markedIn(folder)]);
    const left = readdirSync(folder).filter((name) => !lasting.has(name));
    rmSync(folder, { force: true, recursive: true });
    return left.toSorted();
}
