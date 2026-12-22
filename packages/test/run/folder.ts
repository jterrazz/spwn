import {
    appendFileSync,
    chmodSync,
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

// value: every folder under one, itself first, opened to its owner again; a link is never followed.
function openedAgain(folder: string): void {
    chmodSync(folder, 0o700);
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            openedAgain(join(folder, entry.name));
        }
    }
}

// invariant: a folder of a run is removed though a test closed one inside it, by its mode, and was killed before it
// opened it again. What still cannot be removed is said and left: a folder of another run never fails this one.
export function removed(folder: string): boolean {
    try {
        try {
            rmSync(folder, { force: true, recursive: true });
        } catch {
            openedAgain(folder);
            rmSync(folder, { force: true, recursive: true });
        }
        return true;
    } catch (error) {
        passedOver(folder, error);
        return false;
    }
}

function passedOver(folder: string, error: unknown): void {
    const why = error instanceof Error ? error.message : String(error);
    process.stderr.write(`left as it is, a folder of a run that is gone: ${folder}: ${why}\n`);
}

// invariant: a folder closed by its mode is opened to read its mark, and one that proves not to be the run's gets its
// mode back. One whose mark cannot be read, or that another sweep took meanwhile, is said and left.
function isMarked(folder: string, pid: string, mode: number): boolean {
    const shut = Math.floor(mode / 0o100) % 0o10 !== 0o7;
    try {
        if (shut) {
            chmodSync(folder, 0o700);
        }
        const marked = markedIn(folder)[0] === pid;
        if (shut && !marked) {
            chmodSync(folder, mode);
        }
        return marked;
    } catch (error) {
        passedOver(folder, error);
        return false;
    }
}

// invariant: only the folder of a run whose process is gone, a real folder of this account whose mark names that same
// process, is swept: one a killed run could not remove. A folder that only bears such a name, a run beside this one, or
// another account's, is left as it is.
export function sweep(root: string): readonly string[] {
    return readdirSync(root).filter((name) => {
        const at = join(root, name);
        return isGone(name, at) && removed(at);
    });
}

function isGone(name: string, at: string): boolean {
    const pid = run.exec(name)?.groups?.pid;
    if (pid === undefined || alive(Number(pid))) {
        return false;
    }
    const stat = lstatSync(at, { throwIfNoEntry: false });
    if (stat?.isDirectory() !== true || stat.uid !== process.getuid?.()) {
        return false;
    }
    return isMarked(at, pid, stat.mode);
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
    removed(folder);
    return left.toSorted();
}
