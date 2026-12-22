import { exclusiveMaintenance } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Doubt } from '../../../contract/documents.ts';
import { nextGuestOf } from '../../domain/image.ts';
import type { Naming } from './found.ts';
import { sight } from './found.ts';
import type { Leaving } from './interrupted.ts';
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
    readonly image: string;
    readonly proved: boolean;
    readonly record: ImageRecord;
    readonly verdict: Verdict;
};

// value: what an update left, as it is said to the owner: the name of the image or of the copy, and the way out.
export type Remains = {
    readonly name: string;
    readonly repair: string;
    readonly says: string;
    readonly source: string;
    readonly unproved?: Doubt;
    readonly urgent: boolean;
};

async function halfOf(
    context: Context,
    at: Copying,
    record: ImageRecord,
): Promise<Half | undefined> {
    const { name: image } = record;
    const copy = nextGuestOf(image);
    const kept = record.guest ?? '';
    const opened = await at.open(context);
    const there = await judged(context, opened, copy, { record, recorded: true });
    const old = await sight(context, opened, image, kept);
    const ready = there.is === 'ours' && old.proof === 'absent';
    const named = there.is === 'absent' && old.proof === 'same';
    if (there.is === 'absent' && !named) {
        return undefined;
    }
    const proved = named || there.is === 'ours';
    return { copy, halfway: ready || named, image, proved, record, verdict: there };
}

// invariant: a copy this engine makes now is never one left. A record whose guest is not there leaves nothing.
async function halvesOf(context: Context, at: Copying): Promise<readonly Half[]> {
    const [entries] = await at.book.list(context);
    const found: Half[] = [];
    for (const { document, key } of entries) {
        const beside = key !== document.name && key === nextGuestOf(document.name);
        const live = at.underway?.building.has(key) === true;
        if (beside && !live && (await at.holds?.(context, key)) !== 'machine') {
            const half = await halfOf(context, at, document);
            found.push(...(half ? [half] : []));
        }
    }
    return found;
}

function said({ copy, halfway, image, proved, record, verdict }: Half): Remains {
    const file = record.machinefile ?? '';
    const again = file === '' ? `spwn images update ${image}` : `spwn images build ${file}`;
    if (proved) {
        return {
            name: halfway ? image : copy,
            repair: `Run \`${again}\`, which finishes it.`,
            says: halfway
                ? `The update of the image ${image} was interrupted after the old copy went. The new one is whole.`
                : `An interrupted update left ${copy}, the whole new copy of the image ${image}.`,
            source: record.source,
            urgent: halfway,
        };
    }
    return {
        name: copy,
        repair: `${outOf(copy, verdict)} Then run \`${again}\`.`,
        says: `An interrupted update of the image ${image} may have left the guest ${copy}. Spwn cannot prove it made it, so it left it alone.`,
        source: record.source,
        ...(verdict.is === 'doubtful' ? { unproved: verdict.why } : {}),
        urgent: true,
    };
}

export async function remainsOf(context: Context, at: Copying): Promise<readonly Remains[]> {
    const halves = await halvesOf(context, at);
    return halves.map(said);
}

// invariant: only a swap whose old image is already gone is finished with nobody asking, under the turn and the images
// whole. It answers false when something else holds the keys now, and is asked again then.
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
    const release = exclusiveMaintenance(context);
    if (release === undefined) {
        return false;
    }
    try {
        const naming = {
            book: at.book,
            holds: at.holds,
            opened: await at.open(context),
            unmark: undefined,
        };
        for (const { image } of ready) {
            if (await settle(context, naming, image)) {
                tell(`${image}, whose update was interrupted, has its new copy`);
            }
        }
    } finally {
        release();
    }
    return true;
}
