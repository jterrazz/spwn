import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { yielding } from '../../../../../kernel/confirmation/yielding.ts';
import { nextGuestOf } from '../../domain/image.ts';
import { ending } from './ending.ts';
import { folded } from './found.ts';
import type { Copying } from './halves.ts';
import { orphansOf } from './orphans.ts';

// value: the names whose record says a guest was to be made there, and that nothing holds.
type Unmade = { readonly builds: readonly string[]; readonly images: readonly string[] };

// invariant: a make this engine runs now is none, nor is one whose program an earlier engine left still works, asked
// before the guests are. Guests that cannot be read clear nothing.
async function unmadeOf(context: Context, at: Copying): Promise<Unmade> {
    const live = at.underway?.building;
    const [entries] = await at.book.list(context);
    const rows = at.unmark === undefined ? [] : ((await at.unfinished?.(context)) ?? []);
    const images = entries
        .filter(({ document: one }) => one.fetched === '' && (one.guest ?? '') === '')
        .map(({ key }) => key)
        .filter((name) => live?.has(name) !== true);
    const builds = rows
        .filter(({ guest, identity }) => identity === '' && live?.has(guest) !== true)
        .map(({ guest }) => guest);
    if (images.length === 0 && builds.length === 0) {
        return { builds, images };
    }
    const { all } = await orphansOf(context, at);
    const opened = await at.open(context);
    const guests = await opened.guests(context);
    const held = new Set([
        ...all.map(({ guest }) => guest),
        ...guests.map((one) => folded(one.name)),
    ]);
    const free = (name: string) => !held.has(name);
    return { builds: builds.filter(free), images: images.filter(free) };
}

// invariant: a record written before a guest that was never made is dropped as an engine opens, so a guest a person
// gives that name later is a stranger's by the records too. It is read again while the engine holds those names and
// that of the next copy of each, which no make of one goes on in. It answers false when something else holds one now, or
// when it gave way to an act, and is asked again then.
export async function forgotten(context: Context, at: Copying): Promise<boolean> {
    const seen = await unmadeOf(context, at);
    if (seen.builds.length === 0 && seen.images.length === 0) {
        return true;
    }
    const names = [...seen.images, ...seen.images.map(nextGuestOf), ...seen.builds];
    return await yielding(context, names, async ({ reading, writing }) => {
        const { builds, images } = await unmadeOf(reading, at);
        await writing(async () => {
            await ending(context, async () => {
                for (const name of images.filter((one) => seen.images.includes(one))) {
                    await at.book.delete(context, name);
                }
                for (const guest of builds.filter((one) => seen.builds.includes(one))) {
                    await at.unmark?.(context, guest);
                }
            });
        });
    });
}
