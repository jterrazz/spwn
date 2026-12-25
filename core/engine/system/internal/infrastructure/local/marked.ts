import type { Marked } from '../../../contract/git.ts';
import type { Boot, Described } from '../../../contract/kernel.ts';

// value: the most bytes read of a small file: a HEAD or a branch of git says one name or one commit.
const most = 4096;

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
