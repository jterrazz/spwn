import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Orphan, Works } from '../../../../hypervisor/contract/work.ts';
import { buildGuestOf, nextGuestOf } from '../../domain/image.ts';
import { deleteOf } from '../../domain/way.ts';
import type { Copying } from './halves.ts';
import type { Remains } from './interrupted.ts';

type Left = { readonly all: readonly Orphan[]; readonly works: undefined | Works };

// invariant: a fetch is recorded before it starts, a replacement under its next name, and a
// build in the unfinished list. Any damage or unexpected key still takes the full recovery path.
export async function nothingToSettle(
    context: Context,
    at: Pick<Copying, 'book' | 'unfinished'>,
): Promise<boolean> {
    const [entries, damaged] = await at.book.list(context);
    return (
        damaged.length === 0 &&
        entries.every(({ document, key }) => key === document.name && document.fetched !== '') &&
        ((await at.unfinished?.(context)) ?? []).length === 0
    );
}

// value: the programs an earlier engine left running for the images.
// invariant: every fetch and every build is written down before its first program runs, so with none unfinished the
// hypervisor is not opened to be asked.
export async function orphansOf(
    context: Context,
    at: Pick<Copying, 'book' | 'open' | 'unfinished'>,
): Promise<Left> {
    const [entries] = await at.book.list(context);
    const begun = entries.some(({ document }) => document.fetched === '');
    if (!begun && ((await at.unfinished?.(context)) ?? []).length === 0) {
        return { all: [], works: undefined };
    }
    const { works } = await at.open(context);
    return { all: (await works?.left(context)) ?? [], works };
}

// value: the fetches an earlier engine left running, each said with the one command that ends it.
export async function fetchesLeft(context: Context, at: Copying): Promise<readonly Remains[]> {
    const { all } = await orphansOf(context, at);
    const [entries] = await at.book.list(context);
    return all
        .filter(({ act }) => act === 'fetch')
        .map(({ guest }) => ({
            name: guest,
            repair: `The fetch goes on, though the engine that began it has ended. Run \`${deleteOf(guest)}\` to end it and take back what it brought. Your images and machines stay.`,
            says: `A fetch of the image ${guest} goes on, started by an engine that ended before it.`,
            source: entries.find(({ key }) => key === guest)?.document.source ?? '',
            urgent: true,
            way: { act: 'delete', image: guest },
        }));
}

// value: whether a program an earlier engine left running for the image of that name, or for its new copy, was ended.
// invariant: only such a program is ended, by what was written down of it: one of this engine is never listed.
export async function endedFor(
    context: Context,
    at: Pick<Copying, 'book' | 'open' | 'unfinished'>,
    name: string,
): Promise<boolean> {
    const { all, works } = await orphansOf(context, at);
    const guests = new Set([buildGuestOf(name), name, nextGuestOf(name)]);
    const found = all.filter(({ guest }) => guests.has(guest));
    for (const one of found) {
        await works?.end(context, one);
    }
    return found.length > 0;
}

// invariant: no engine carries on the build of another, so what one left running for a build is ended with nobody
// asking. A fetch is left running, and said: the owner may want it.
export async function buildsEnded(
    context: Context,
    at: Copying,
    tell: (said: string) => void,
): Promise<void> {
    const { all, works } = await orphansOf(context, at);
    for (const one of all.filter(({ act }) => act === 'build')) {
        await works?.end(context, one);
        tell(`what an interrupted image build left running for ${one.guest} was ended`);
    }
}
