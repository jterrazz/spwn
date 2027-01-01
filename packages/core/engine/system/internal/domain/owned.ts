import type { Standing } from '../../contract/git.ts';

// value: whether a mode lets its group or others write: the bit of 2 in either of its two last octal digits.
function shared(mode: number): boolean {
    return Math.floor(mode / 0o10) % 0o4 >= 0o2 || mode % 0o4 >= 0o2;
}

// value: why what stands at a path is not a user's alone: a link, another user's, or one others may write; none when it
// is. What is another user's is said before who may write it, since only its owner can change that.
export type Foreign = 'link' | 'other' | 'shared';

export function foreignOf(
    stand: Pick<Standing, 'kind' | 'mode' | 'uid'>,
    uid: number,
): Foreign | undefined {
    if (stand.kind === 'link') {
        return 'link';
    }
    if (stand.uid !== uid) {
        return 'other';
    }
    return shared(stand.mode) ? 'shared' : undefined;
}

// value: whether a path is a folder or lies in it, by their words.
export function isUnder(path: string, folder: string): boolean {
    return path === folder || path.startsWith(folder.endsWith('/') ? folder : `${folder}/`);
}
