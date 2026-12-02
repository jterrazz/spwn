import { linkMode } from '../fs/modes.ts';
import { pathKnown } from '../fs/names.ts';
import { refuse } from '../fs/refusal.ts';
import { entry, path } from './checks.ts';
import { absent, searched } from './way.ts';
import type { Doorway } from './way.ts';

export function readlinkat(way: Doorway, dir: number, written: string): string {
    const name = entry(written);
    const folder = searched(way, dir);
    const inode = way.files.entry(folder, name) ?? refuse('ENOENT');
    const node = way.files.inode(inode);
    return node.kind === 'link' ? node.target : refuse('EINVAL');
}

export function symlinkat(way: Doorway, dir: number, written: string, target: string): void {
    const name = entry(written);
    const text = path(target);
    pathKnown(text, "a link's text");
    const folder = searched(way, dir);
    absent(way, folder, name);
    const perm = linkMode(way.files.state.system, way.actor.umask);
    const made = way.files.made('link', perm, way.descriptors.owner(folder, way.actor), folder);
    way.files.inode(made).target = text;
    way.files.add(folder, name, made);
}

export function linkat(way: Doorway, dir: number, written: readonly [string, string]): void {
    const from = entry(written[0]);
    const to = entry(written[1]);
    const { files } = way;
    const folder = searched(way, dir);
    const inode = files.entry(folder, from) ?? refuse('ENOENT');
    const darwin = files.state.system === 'darwin';
    if (darwin && files.inode(inode).kind === 'folder') {
        refuse('EPERM');
    }
    absent(way, folder, to);
    if (files.inode(inode).kind === 'folder') {
        refuse('EPERM');
    }
    files.inode(inode).nlink += 1;
    files.add(folder, to, inode);
}
