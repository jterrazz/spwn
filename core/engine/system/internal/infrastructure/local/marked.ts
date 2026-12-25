import type { Marked } from '../../../contract/git.ts';
import type { Boot, Described, KernelClock } from '../../../contract/kernel.ts';

// value: the most bytes read of a small file: a HEAD or a branch of git says one name or one commit.
const most = 4096;

// value: how lately a path may have changed, in milliseconds, for another change to bear the same date: more than the
// grain of the clock of any file system, which counts whole seconds at worst, by two.
const grain = 2000;

function said({ dev, ino, mtime, size, uid, wrote }: Described): string {
    return [dev, ino, size, uid, wrote?.file ?? mtime].map(String).join(':');
}

// value: the mark of what stands at a path, by the verbs of a kernel with no door: where it is, its length, its owner
// and when anything of it last changed; a link's with that of what it leads to, none when either is missing.
export function markOf(boot: Pick<Boot, 'lstat' | 'stat'>): Marked {
    return async (path) => {
        const own = await boot.lstat(path);
        if (!('value' in own)) {
            return;
        }
        if (own.value.kind !== 'link') {
            return said(own.value);
        }
        const led = await boot.stat(path);
        return 'value' in led ? `${said(own.value)} ${said(led.value)}` : undefined;
    };
}

// value: the mark of what stands at a path once a change to come would show in it: none when nothing stands there, when
// it is a link, when nothing says when it last changed, and when that is within the grain of the clock, or to come.
export function settledOf(boot: Pick<Boot, 'lstat'>, clock: Pick<KernelClock, 'now'>): Marked {
    return async (path) => {
        const latest = BigInt(Math.floor(clock.now()) - grain) * 1_000_000n;
        const own = await boot.lstat(path);
        return 'value' in own &&
            own.value.kind !== 'link' &&
            own.value.wrote !== undefined &&
            own.value.wrote.file < latest
            ? said(own.value)
            : undefined;
    };
}

// value: the words of a small file, no link followed at its end; none when it is not there, is no plain file, or is
// longer than a name or a commit of git takes.
export function textOf(
    boot: Pick<Boot, 'close' | 'fstat' | 'openFile' | 'read'>,
): (path: string) => Promise<string | undefined> {
    return async (path) => {
        const opened = await boot.openFile(path);
        if (!('value' in opened)) {
            return;
        }
        try {
            const told = await boot.fstat(opened.value);
            if (!('value' in told) || told.value.kind !== 'file' || told.value.size > most) {
                return;
            }
            const read = await boot.read(opened.value, most);
            return 'value' in read ? new TextDecoder().decode(read.value) : undefined;
        } finally {
            await boot.close(opened.value);
        }
    };
}
