import { lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error instanceof Error && 'code' in error && error.code === 'EPERM';
    }
}

// value: the process a short home says it stands for, none for a folder that says none.
function runOf(home: string): number {
    try {
        return Number(readFileSync(join(home, 'run'), 'utf8')) || 0;
    } catch {
        return 0;
    }
}

// invariant: a run the runner kills cannot remove its short home, so the suite does before its first story and after
// its last: only a folder of this account named as the stand-in names one, whose `run` holds a process that is gone.
export function swept(root = '/tmp'): readonly string[] {
    const gone = readdirSync(root).filter((name) => {
        const home = join(root, name);
        const stat = /^s\.[A-Za-z0-9]{6}$/u.test(name)
            ? lstatSync(home, { throwIfNoEntry: false })
            : undefined;
        const pid =
            stat?.isDirectory() === true && stat.uid === process.getuid?.() ? runOf(home) : 0;
        return pid !== 0 && !alive(pid);
    });
    for (const name of gone) {
        rmSync(join(root, name), { force: true, recursive: true });
    }
    return gone;
}
