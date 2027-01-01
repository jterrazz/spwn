import type { Marked } from '../../../contract/git.ts';
import type { Boot, Described } from '../../../contract/kernel.ts';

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
