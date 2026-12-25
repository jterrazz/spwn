import type { Judge } from '../../contract/git.ts';
import { whole } from '../domain/objects.ts';

// value: how a HEAD that stands on a branch names it, a clean path below `refs`.
const branch = /^ref: (?<ref>refs\/[^\s\0]+)$/u;

// value: the path below a `.git` of the branch a HEAD names, none for a path that climbs.
function branchOf(head: string): string | undefined {
    const ref = branch.exec(head)?.groups?.ref;
    return ref?.split('/').some((step) => ['', '.', '..'].includes(step)) === true
        ? undefined
        : ref;
}

// invariant: what says which commit the HEAD of a clone is, read with no program: the words of its `HEAD`, those of the
// branch it names, and, for a branch with no file of its own, the mark of `packed-refs`. A HEAD said any other way, one
// that names a path that climbs or a branch that names another, has none, and git is asked each time.
export async function standsAt(
    { mark, text }: Pick<Judge, 'mark' | 'text'>,
    git: string,
): Promise<string | undefined> {
    if (mark === undefined || text === undefined) {
        return undefined;
    }
    const said = await text(`${git}/HEAD`);
    const head = said?.trim();
    if (head === undefined || whole.test(head)) {
        return head;
    }
    const ref = branchOf(head);
    if (ref === undefined) {
        return undefined;
    }
    const at = await text(`${git}/${ref}`);
    if (at !== undefined) {
        return whole.test(at.trim()) ? `${ref} ${at.trim()}` : undefined;
    }
    const packed = await mark(`${git}/packed-refs`);
    return packed === undefined ? undefined : `${ref} packed ${packed}`;
}
