import type { Known } from '../../../../application/fleet/gateway.ts';
import { once } from '../deadline.ts';
import { imagesIn } from '../images.ts';
import type { Link } from '../watched.ts';
import { textOf } from './asked.ts';
import { proofOf } from './listed.ts';

// invariant: a machine of this device as the engine knows it now: its name and its mark, that of the doubt when nothing
// invariant: proves it. A read that failed, or that names no machine, is unread: it never passes for one with no doubt.
export async function knownOf(link: Link, id: string): Promise<Known | undefined> {
    const told = await once(link, { call: 'machines.show', input: { name: id }, word: {} });
    const name = told.kind === 'answer' ? textOf(told.answer, 'name') : undefined;
    if (told.kind !== 'answer' || name === undefined || name === '') {
        return undefined;
    }
    const { proof } = proofOf(told.answer);
    const doubt = proof === 'unproved' ? textOf(told.answer, 'doubt') : undefined;
    const mark = doubt ?? textOf(told.answer, 'seen');
    return {
        ...(mark === undefined || mark === '' ? {} : { mark }),
        name,
        ...(proof === undefined ? {} : { proof }),
    };
}

// value: an image of this Mac as the engine knows it now: the mark of its doubt, or neither doubt nor mark. One that is
// value: not listed has none.
export async function imageKnownOf(link: Link, name: string): Promise<Known | undefined> {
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
