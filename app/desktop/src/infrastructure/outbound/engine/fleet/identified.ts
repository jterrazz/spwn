import type { Known } from '../../../../application/fleet/gateway.ts';
import { once } from '../deadline.ts';
import { imagesIn } from '../images.ts';
import type { Link } from '../watched.ts';
import { textOf } from './asked.ts';
import { proofOf } from './listed.ts';

// value: a machine of this device as the engine knows it now: its name and its mark, that of the doubt when nothing
// value: proves it, or neither when the engine cannot say.
export async function knownOf(link: Link, id: string): Promise<Known | undefined> {
    const told = await once(link, { call: 'machines.show', input: { name: id }, word: {} });
    if (told.kind !== 'answer') {
        return told.kind === 'failure' ? {} : undefined;
    }
    const { proof } = proofOf(told.answer);
    const name = textOf(told.answer, 'name');
    const doubt = proof === 'unproved' ? textOf(told.answer, 'doubt') : undefined;
    const mark = doubt ?? textOf(told.answer, 'seen');
    return {
        ...(mark === undefined || mark === '' ? {} : { mark }),
        ...(name === undefined ? {} : { name }),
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
