import type { Subprocess } from 'bun';
import {
    constants,
    copyFileSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Ground } from '../../../../double/src/attesting.ts';

const listening = join(import.meta.dir, 'listen.ts');
const locking = join(import.meta.dir, '../__fixtures__/lock.pl');

// value: how long a process laid for a case may take to be ready, and to go, in milliseconds.
const patience = 10_000;

function until(what: string, done: () => boolean): void {
    const end = Date.now() + patience;
    while (!done()) {
        if (Date.now() > end) {
            throw new Error(`waited too long for ${what}`);
        }
        Bun.sleepSync(20);
    }
}

function text(file: string): string {
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

// value: whether a process is gone: the runner waits with no event of its own, so one that ended may stay unread.
function gone({ pid }: Subprocess): boolean {
    const state = Bun.spawnSync(['/bin/ps', '-o', 'stat=', '-p', String(pid)]);
    return /^Z?$/u.test(state.stdout.toString().trim().slice(0, 1));
}

// value: the command that lays one thing a case starts from. A listener is a copy of this runner's own program under
// the name `listener`, the one a case reads.
function command(
    entry: Ground['serve'][number],
    { folder, home }: { readonly folder: string; readonly home: string },
): string[] {
    if (entry.held !== undefined) {
        const machine = entry.held.MACHINE ?? '';
        return ['/usr/bin/perl', locking, join(home, '.tart/vms', machine, 'config.json')];
    }
    const listener = join(folder, 'listener');
    if (!existsSync(listener)) {
        copyFileSync(process.execPath, listener, constants.COPYFILE_FICLONE);
    }
    const { ADDRESS = '', PORT = '', STATUS = '' } = entry.listening ?? {};
    return [listener, listening, ADDRESS, PORT, STATUS];
}

// invariant: what a case starts from is laid in its order, each ready before the next, in a folder outside the case's
// home; each ends with the runner, whose end closes its input, and the function given back returns once all are gone.
export function laid(home: string, serve: Ground['serve']): () => void {
    if (serve.length === 0) {
        return () => undefined;
    }
    const folder = mkdtempSync(join(tmpdir(), 'laid-'));
    const started: Subprocess[] = [];
    const end = (): void => {
        for (const each of started) {
            each.kill('SIGKILL');
        }
        until('what a case started from to go', () => started.every(gone));
        rmSync(folder, { force: true, recursive: true });
    };
    try {
        for (const [at, entry] of serve.entries()) {
            const [out, err] = [join(folder, `${at}.out`), join(folder, `${at}.err`)];
            const run = Bun.spawn(command(entry, { folder, home }), {
                cwd: folder,
                stderr: Bun.file(err),
                stdin: 'pipe',
                stdout: Bun.file(out),
            });
            started.push(run);
            until(`${Object.keys(entry).join(',')} to be ready`, () => {
                if (gone(run)) {
                    throw new Error(`what a case starts from ended: ${text(err)}`);
                }
                return statSync(out, { throwIfNoEntry: false }) !== undefined && text(out) !== '';
            });
        }
    } catch (error) {
        end();
        throw error;
    }
    return end;
}
