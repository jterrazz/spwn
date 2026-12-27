import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { yielding } from '../../../../../kernel/confirmation/yielding.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { buildGuestOf, fetched, nextGuestOf } from '../../domain/image.ts';
import { making, notOurs, wayOut } from '../../domain/way.ts';
import { ending } from './ending.ts';
import type { Naming } from './found.ts';
import { folded, sight } from './found.ts';
import type { Leaving, Remains } from './interrupted.ts';
import type { ImageRecord } from './record.ts';
import { settle } from './replacing.ts';
import { judged, outOf } from './verdict.ts';
import type { Verdict } from './verdict.ts';

// value: what is read to say which copies an engine that died left beside the images.
export type Copying = Leaving & {
    readonly book: Book<ImageRecord>;
    readonly holds?: Naming['holds'];
};

// value: a copy left by an update: the image it is of, the guest it stands in, whether that guest is proved, whether
// the copy was whole, and whether the image it replaces is gone, so only its name is left to take.
type Half = {
    readonly copy: string;
    readonly halfway: boolean;
    // value: whether a guest that is not Spwn's has the name the copy would take.
    readonly held: boolean;
    readonly image: string;
    readonly proved: boolean;
    readonly record: ImageRecord;
    readonly verdict: Verdict;
    readonly whole: boolean;
};

async function halfOf(
    context: Context,
    at: Copying,
    record: ImageRecord,
    own: ImageRecord | undefined,
): Promise<Half | undefined> {
    const { name: image } = record;
    const copy = nextGuestOf(image);
    const kept = record.guest ?? '';
    const opened = await at.open(context);
    const there = await judged(context, opened, copy, { record, recorded: true });
    const old = await sight(context, opened, image, kept);
    const whole = record.fetched !== '';
    const ready = whole && there.is === 'ours' && old.proof === 'absent';
    const named = whole && there.is === 'absent' && old.proof === 'same';
    if (there.is === 'absent' && !named) {
        return undefined;
    }
    const under = { record: own, recorded: own !== undefined };
    const { is } = await judged(context, opened, image, under);
    const held = !named && is === 'strange';
    const proved = named || there.is === 'ours';
    return { copy, halfway: ready || named, held, image, proved, record, verdict: there, whole };
}

// invariant: a copy this engine makes now is never one left. A record whose guest is not there leaves nothing.
async function halvesOf(context: Context, at: Copying): Promise<readonly Half[]> {
    const [entries] = await at.book.list(context);
    const found: Half[] = [];
    for (const { document, key } of entries) {
        const beside = key !== document.name && key === nextGuestOf(document.name);
        const live = at.underway?.building.has(key) === true;
        if (beside && !live && (await at.holds?.(context, key)) !== 'machine') {
            const own = entries.find((one) => one.key === document.name)?.document;
            const half = await halfOf(context, at, document, own);
            found.push(...(half ? [half] : []));
        }
    }
    return found;
}

function said({ copy, halfway, held, image, proved, record, verdict, whole }: Half): Remains {
    const { machinefile, source } = record;
    const again = making('again', image, machinefile);
    if (proved && !whole) {
        return {
            name: copy,
            says: `A failed update of the image ${image} left ${copy}, and Spwn could not remove it.`,
            source,
            urgent: true,
            ...wayOut({ way: again }),
        };
    }
    if (proved && held) {
        return {
            name: copy,
            says: `An interrupted update left ${copy}, the whole new copy of the image ${image}, and a guest Spwn did not make has the name ${image}.`,
            source,
            urgent: true,
            ...outOf(copy, verdict),
        };
    }
    if (proved) {
        return {
            name: halfway ? image : copy,
            says: halfway
                ? `The update of the image ${image} was interrupted after the old copy went. The new one is whole.`
                : `An interrupted update left ${copy}, the whole new copy of the image ${image}.`,
            source,
            urgent: halfway,
            ...wayOut({ way: making('finish', image, machinefile) }),
        };
    }
    return {
        name: copy,
        says: `An interrupted update of the image ${image} may have left the guest ${copy}. Spwn cannot prove it made it, so it left it alone.`,
        source,
        urgent: true,
        ...outOf(copy, verdict, again),
    };
}

// invariant: a guest nothing records under the name of a copy stops every update of its image, so it is said too. Only
// the guests can say it, so the hypervisor is asked each time, and what is read often leaves it out.
export async function strangersOf(context: Context, at: Copying): Promise<readonly Remains[]> {
    const [entries] = await at.book.list(context);
    const keys = new Set(entries.map(({ key }) => key));
    const files = new Map(fetched.map(({ name }) => [name, '']));
    for (const { document, key } of entries) {
        if (key === document.name) {
            files.set(key, document.machinefile ?? '');
        }
    }
    const opened = await at.open(context);
    const all = await opened.guests(context);
    const found: Remains[] = [];
    for (const [image, file] of files) {
        const copy = nextGuestOf(image);
        const there = all.some((guest) => folded(guest.name) === copy);
        const live = at.underway?.building.has(copy) === true;
        if (there && !keys.has(copy) && !live && (await at.holds?.(context, copy)) !== 'machine') {
            found.push({
                name: copy,
                says: `The guest ${copy} has the name Spwn updates the image ${image} in, and no record says Spwn made it.`,
                source: '',
                urgent: true,
                ...notOurs(copy, making('again', image, file)),
            });
        }
    }
    return [...found, ...(await benchesOf(context, at, all, files))];
}

// value: the guests nothing records under the name of a build guest. The image can be one Spwn never held, so each such
// name is said, with the build to run next when its Machinefile is known.
async function benchesOf(
    context: Context,
    at: Copying,
    all: readonly Guest[],
    files: ReadonlyMap<string, string>,
): Promise<readonly Remains[]> {
    const found: Remains[] = [];
    for (const { name: guest } of all) {
        const name = folded(guest);
        const live = at.underway?.building.has(name) === true;
        const bench = name.startsWith(buildGuestOf('')) && !live && !files.has(name);
        if (bench && (await at.holds?.(context, name)) === undefined) {
            const [image, file = ''] = [...files].find(([one]) => buildGuestOf(one) === name) ?? [
                '',
            ];
            found.push({
                name: guest,
                says: `The guest ${guest} has a name Spwn builds an image in, and no record says Spwn made it.`,
                source: '',
                urgent: true,
                ...notOurs(guest, file === '' ? undefined : making('again', image, file)),
            });
        }
    }
    return found;
}

export async function remainsOf(context: Context, at: Copying): Promise<readonly Remains[]> {
    const halves = await halvesOf(context, at);
    return halves.map(said);
}

// invariant: only a swap whose old image is already gone is finished with nobody asking, while the engine holds
// its name and that of its new copy. It answers false when something else holds one now, or when it gave way to an act,
// and is asked again then.
export async function finished(
    context: Context,
    at: Copying,
    tell: (said: string) => void,
): Promise<boolean> {
    const halves = await halvesOf(context, at);
    const ready = halves.filter(({ halfway }) => halfway);
    if (ready.length === 0) {
        return true;
    }
    const names = ready.flatMap(({ image }) => [image, nextGuestOf(image)]);
    return await yielding(context, names, async ({ writing }) => {
        const naming = {
            book: at.book,
            holds: at.holds,
            opened: await at.open(context),
            unmark: undefined,
        };
        for (const { image } of ready) {
            await writing(async () => {
                if (await ending(context, async () => await settle(context, naming, image))) {
                    tell(`${image}, whose update was interrupted, has its new copy`);
                }
            });
        }
    });
}
