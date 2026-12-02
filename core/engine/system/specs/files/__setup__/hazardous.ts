import type { Files } from '../../../contract/files.ts';
import { Disk, fresh } from './disk.ts';
import type { Ground } from './disk.ts';

// value: a home and a folder outside it, which holds what no act on the home may change.
export async function hazardous(
    open: () => Promise<Ground>,
): Promise<readonly [Files, Disk, Disk]> {
    const ground = await open();
    const [files, home] = await fresh(ground, 'home-');
    const outside = new Disk(ground, await ground.folder('outside-'));
    await outside.lay('target', 'theirs', 0o644);
    await outside.lay('folder/config', 'theirs', 0o644);
    return [files, home, outside];
}

// value: what the folder outside holds, which no act on the home may change.
export async function untouched(outside: Disk): Promise<readonly unknown[]> {
    return [
        await outside.dataOf('target'),
        await outside.dataOf('folder/config'),
        await outside.names('folder'),
    ];
}

export const asLaid = ['theirs', 'theirs', ['config']];

export async function link(disk: Disk, target: string, name: string): Promise<void> {
    await disk.ground.symlink(target, disk.at(name));
}

export function fifo(path: string): void {
    if (Bun.spawnSync(['mkfifo', '-m', '0644', path]).exitCode !== 0) {
        throw new Error(`no pipe could be made at ${path}`);
    }
}
