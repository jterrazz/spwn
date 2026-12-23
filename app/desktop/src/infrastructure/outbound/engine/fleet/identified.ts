import type { Known } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { once } from '../deadline.ts';
import { imagesIn } from '../images.ts';
import type { Link } from '../watched.ts';
import { textOf } from './asked.ts';
import { proofOf } from './listed.ts';
import { shownAs } from './placed.ts';
import type { Known as Places } from './placed.ts';

// invariant: a machine of this device as the engine knows it now: its name and its mark, that of the doubt when it is
// invariant: to be deleted and nothing proves it. A read that failed, or that names no machine, is unread: it never
// invariant: passes for one with no doubt.
async function knownOf(link: Link, id: string, deleting: boolean): Promise<Known | undefined> {
    const told = await once(link, { call: 'machines.show', input: { name: id }, word: {} });
    const name = told.kind === 'answer' ? textOf(told.answer, 'name') : undefined;
    if (told.kind !== 'answer' || name === undefined || name === '') {
        return undefined;
    }
    const { proof } = proofOf(told.answer);
    const doubt = deleting && proof === 'unproved' ? textOf(told.answer, 'doubt') : undefined;
    const mark = doubt ?? textOf(told.answer, 'seen');
    return {
        ...(mark === undefined || mark === '' ? {} : { mark }),
        name,
        ...(proof === undefined ? {} : { proof }),
    };
}

// value: an image of this Mac as the engine knows it now: the mark of its doubt, or neither doubt nor mark. One that is
// value: not listed has none.
async function imageKnownOf(link: Link, name: string): Promise<Known | undefined> {
    const told = await once(link, { call: 'images.list', input: {}, word: {} });
    const listed = told.kind === 'answer' ? imagesIn(told.answer) : undefined;
    if (listed === undefined) {
        return undefined;
    }
    const image = listed.find((one) => one.name === name);
    return {
        ...(image?.doubt === undefined ? {} : { mark: image.doubt }),
        name,
        ...(image?.unproved && { proof: 'unproved' as const }),
    };
}

// value: what an act is about as the engine knows it now. A machine that has another name since has the list read again.
export async function knownNow(link: Link, places: Places, call: Call): Promise<Known | undefined> {
    if (call.inputs.image !== undefined) {
        return await imageKnownOf(link, text(call, 'image'));
    }
    const machine = text(call, 'name');
    const now = await knownOf(link, machine, call.name === 'machines.delete');
    if (now?.name !== undefined && now.name !== shownAs(places, machine)) {
        link.acts?.answered('machines.delete');
    }
    return now;
}
