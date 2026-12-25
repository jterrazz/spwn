import type { Context } from '../../../../kernel/confirmation/context.ts';
import { looks } from '../../../../kernel/confirmation/context.ts';
import type { Judge } from '../../contract/git.ts';
import { whole } from '../domain/objects.ts';

// value: how a HEAD that stands on a branch names it, a clean path below `refs`.
const branch = /^ref: (?<ref>refs\/[^\s\0]+)$/u;

// value: what the files of a HEAD say at one moment: their marks and words, and the commit, where they name it plainly.
type Stamp = { readonly commit?: string; readonly said: string };

type Reads = Pick<Judge, 'settled' | 'stand' | 'text'>;

// value: the path below a `.git` of the branch a HEAD names, none for a path that climbs.
function branchOf(head: string): string | undefined {
    const ref = branch.exec(head)?.groups?.ref;
    return ref?.split('/').some((step) => ['', '.', '..'].includes(step)) === true
        ? undefined
        : ref;
}

// value: the mark of a small file, then its words: a write between the two shows in the mark read next.
async function fileAt({ settled, text }: Reads, path: string): Promise<Stamp | undefined> {
    const mark = await settled?.(path);
    const words = mark === undefined ? undefined : await text?.(path);
    return words === undefined ? undefined : { commit: words.trim(), said: `${mark} ${words}` };
}

// value: the mark of the closest folder that stands above a branch with no file of its own, where one would appear.
async function aboveOf(judge: Reads, git: string, ref: string): Promise<string | undefined> {
    const steps = ref.split('/').slice(0, -1);
    while (steps.length > 1 && (await judge.stand(`${git}/${steps.join('/')}`)) === undefined) {
        steps.pop();
    }
    return await judge.settled?.(`${git}/${steps.join('/')}`);
}

// value: what stands for a branch with no file of its own: `packed-refs`, and the folder that file would appear in.
async function packedAt(judge: Reads, git: string, ref: string): Promise<Stamp | undefined> {
    const above = await aboveOf(judge, git, ref);
    const packed = await judge.settled?.(`${git}/packed-refs`);
    return above === undefined || packed === undefined
        ? undefined
        : { said: `packed ${above} ${packed}` };
}

// value: what stands for a branch by its own file, none for one that names no commit.
async function looseAt(judge: Reads, path: string): Promise<Stamp | undefined> {
    const own = await fileAt(judge, path);
    return whole.test(own?.commit ?? '') ? own : undefined;
}

// invariant: what says which commit the HEAD of a clone is, read with no program: its `HEAD`, the file of the branch it
// names, and, for a branch with none, `packed-refs` and the folder that file would appear in. There is none when any of
// them cannot be read, changed too lately to be told from a change to come, or says a commit any other way.
async function stampOf(judge: Reads, git: string): Promise<Stamp | undefined> {
    const head = await fileAt(judge, `${git}/HEAD`);
    if (head === undefined || whole.test(head.commit ?? '')) {
        return head;
    }
    const ref = branchOf(head.commit ?? '');
    if (ref === undefined) {
        return undefined;
    }
    const stands = await judge.stand(`${git}/${ref}`);
    const named =
        stands === undefined
            ? await packedAt(judge, git, ref)
            : await looseAt(judge, `${git}/${ref}`);
    return named === undefined ? undefined : { ...named, said: `${head.said} ${named.said}` };
}

// value: the commit each clone's HEAD was last said to be, and what its files said of it while git answered.
export class Heads {
    readonly #judge: Reads;
    readonly #kept = new Map<string, { readonly commit: string; readonly said?: string }>();

    constructor(judge: Reads) {
        this.#judge = judge;
    }

    // invariant: the commit of a HEAD is asked of git each time but by a look, which is handed the one git last said while
    // the files that say it are as they were. It is kept only when they said the same before git ran and after it answered,
    // and name no other commit, so none is kept of a HEAD that moved meanwhile, there and back included.
    async of(
        context: Context,
        clone: string,
        ask: () => Promise<string>,
    ): Promise<{ readonly commit: string; readonly moved: boolean }> {
        const before = await stampOf(this.#judge, `${clone}/.git`);
        const kept = this.#kept.get(clone);
        if (looks(context) && before !== undefined && kept?.said === before.said) {
            return { commit: kept.commit, moved: false };
        }
        const commit = await ask();
        const after = await stampOf(this.#judge, `${clone}/.git`);
        const same =
            before !== undefined &&
            before.said === after?.said &&
            (before.commit ?? commit) === commit;
        this.#kept.set(clone, same ? { commit, said: before.said } : { commit });
        return { commit, moved: commit !== kept?.commit };
    }
}
