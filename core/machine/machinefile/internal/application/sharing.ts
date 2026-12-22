import { remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { strict } from '../../../../extension/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Wired } from '../../../../kernel/schema/described.ts';
import { follows, mark, marks, share, shares } from '../../contract/documents.ts';
import type { Followed } from '../../contract/documents.ts';

// invariant: the word is kept beside the association, never inside it, so an older engine still reads what the machine
// follows. An association with no mark for its file is an older engine's; one marked whose word is gone lost it.

// value: the shared sources of a chain, each by its name with where it comes from.
export type Sources = Readonly<Record<string, string>>;

// value: what a person said of the night of a file: it may apply it; nothing, on an association from before the word
// was kept; or nothing for what it is now, and why.
export type Word = 'allowed' | 'older' | { readonly why: string };

// invariant: a follow writes its mark, then its association, then its word. Whichever write fails, what is left is the
// association before it with its own word, or a marked one with none, which allows nothing: never an older engine's.
export async function associate(
    context: Context,
    machine: Machine,
    followed: Followed,
    sources: Sources,
): Promise<void> {
    const { file } = followed;
    await remember(context, machine, marks, { file });
    await remember(context, machine, follows, followed);
    await remember(context, machine, shares, { file, sources });
}

// invariant: an older engine's association is given its word before its mark: a word that was not written leaves it
// older, so the next night gives it, and a passing failure never loses it.
export async function grant(
    context: Context,
    machine: Machine,
    file: string,
    sources: Sources,
): Promise<void> {
    await remember(context, machine, shares, { file, sources });
    await remember(context, machine, marks, { file });
}

// value: the last document of a history: none, or one that is there and cannot be read.
async function lastOf<Document>(
    wired: Wired<Document>,
    context: Context,
    machine: Machine,
    history: string,
): Promise<'none' | 'unreadable' | { readonly said: Document }> {
    const kept = await machine.history(context, history);
    const raw = kept.at(-1);
    if (raw === undefined) {
        return 'none';
    }
    try {
        return { said: strict(raw, wired) };
    } catch {
        return 'unreadable';
    }
}

// invariant: the word holds for the file it was given for, and for the sources its chain had then, each at the address
// it had: a source that joined since, or a name that now leads elsewhere, was never allowed. A word that is lost, or
// that cannot be read, marked or not, allows nothing.
export async function wordOf(
    context: Context,
    machine: Machine,
    file: string,
    sources: Sources,
): Promise<Word> {
    const marked = await lastOf(mark, context, machine, marks);
    const kept = await lastOf(share, context, machine, shares);
    if (typeof kept !== 'string' && kept.said.file === file) {
        const given = kept.said.sources;
        const names = Object.keys(sources);
        const joined = names.filter((name) => given[name] === undefined);
        const moved = names.filter((name) => given[name] !== sources[name]);
        if (joined.length > 0) {
            return { why: `it now also reads ${joined.join(' and ')}, which you have not allowed` };
        }
        return moved.length === 0
            ? 'allowed'
            : { why: `${moved.join(' and ')} now comes from another address` };
    }
    const unread = kept === 'unreadable' || marked === 'unreadable';
    const lost = unread || (marked !== 'none' && marked.said.file === file);
    return lost ? { why: 'Spwn can no longer read what you allowed' } : 'older';
}
