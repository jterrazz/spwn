import type { Files } from './files.ts';
import type { Actor, FileKind, Laid } from './inodes.ts';
import { linkMode, lowBits, without } from './modes.ts';
import { nameKnown, pathKnown } from './names.ts';
import { refuse } from './refusal.ts';

function kindOf(laid: Exclude<Laid, { readonly link: string }>): FileKind {
    if ('folder' in laid) {
        return 'folder';
    }
    return 'fifo' in laid ? 'fifo' : 'file';
}

function made(files: Files, laid: Laid, folder: number, owner: Actor): number {
    if ('link' in laid) {
        pathKnown(laid.link, "a link's text");
        const link = files.made('link', linkMode(files.state.system, owner.umask), owner, folder);
        files.inode(link).target = laid.link;
        return link;
    }
    const kind = kindOf(laid);
    if (laid.mode !== undefined) {
        lowBits(laid.mode);
    }
    const base = kind === 'folder' ? 0o777 : 0o666;
    const node = files.made(kind, laid.mode ?? without(base, owner.umask), owner, folder);
    if ('file' in laid) {
        files.inode(node).bytes = [...new TextEncoder().encode(laid.file)];
    }
    return node;
}

// value: a tree laid under a folder, one name at a time, every file made the owner's, at its mode or the default of
// the owner's mask.
export function treeLaid(
    files: Files,
    folder: number,
    tree: Readonly<Record<string, Laid>>,
    owner: Actor,
): void {
    for (const [name, one] of Object.entries(tree)) {
        if (name.includes('/') || name === '' || name === '.' || name === '..') {
            refuse('EINVAL');
        }
        nameKnown(name, files.caseless);
        const node = made(files, one, folder, owner);
        files.add(folder, name, node);
        if ('folder' in one) {
            treeLaid(files, node, one.folder, owner);
        }
    }
}
