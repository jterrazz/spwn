import { calledOf } from '../../../../application/fleet/erased.ts';
import type { Offer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Failure } from '../watched.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

const deletion = (image: string): Offer => ({
    call: { inputs: { image }, name: 'images.delete' },
    verb: 'Delete the image first…',
});

const stop = (machine: string): Offer => ({
    call: { inputs: { names: [machine] }, name: 'machines.stop' },
    verb: 'Stop it…',
});

const fetched = (image: string): Offer => ({
    call: { inputs: { image }, name: 'images.update' },
    verb: 'Fetch it again…',
});

// invariant: what an earlier build or update left, in the way of an act, is deleted by its own name first. Its question
// invariant: is asked on its own row, with the doubt that row has. One that is not Spwn's has no button.
function cleared({ repair, subject, when }: Failure): Ran {
    const guest = /`\S+ images delete (?<name>[^\s`]+)/u.exec(repair ?? '')?.groups?.name;
    return guest === undefined
        ? {
              kind: 'refused',
              said: `Nothing changed: ${subject ?? when}. Rename or delete that guest with Tart, then try again.`,
          }
        : {
              kind: 'refused',
              offer: { ...deletion(guest), verb: 'Delete it…' },
              said: `Nothing changed: ${calledOf(guest)} is in the way, and Spwn cannot be sure it made it.`,
          };
}

// value: the two sizes of a refusal for want of room, in one line; the engine's own sentence when they cannot be read.
function roomOf(image: string, { subject, when }: Failure): string {
    const sizes = /up to (?<needs>\d+) GB.* (?<free>\d+) GB are free/u.exec(subject ?? '')?.groups;
    return sizes === undefined
        ? (subject ?? when)
        : `Not updated: the new copy of ${image} needs up to ${sizes.needs} GB, and ${sizes.free} GB are free.`;
}

// value: a refusal one act of the window gets out of, said with that act beside it; every other keeps its own words.
export function wayOutOf(call: Call, failure: Failure): Ran | undefined {
    const { code, subject } = failure;
    const [image, machine] = [text(call, 'image'), text(call, 'name')];
    if (code === refusals.interrupted && machine !== '') {
        return {
            kind: 'refused',
            offer: stop(machine),
            said: `Spwn ended in the middle of an earlier start of ${subject ?? 'this machine'}. Stop it, then start it again.`,
        };
    }
    if (code === refusals.unproved && image !== '' && !call.name.startsWith('images.')) {
        return {
            kind: 'refused',
            offer: { ...fetched(image), verb: 'Update the image first…' },
            said: `Nothing changed: Spwn cannot be sure it made ${image}.`,
        };
    }
    if (code === refusals.buildLeft) {
        return cleared(failure);
    }
    if (code === refusals.noRoom && image !== '') {
        return {
            kind: 'refused',
            offer: deletion(image),
            said: roomOf(image, failure),
        };
    }
    return undefined;
}

// value: what follows an act that ran: an image deleted can be fetched again, a guest a build or an update left cannot.
export function nextOf(call: Call): { readonly offer?: Offer } {
    const image = text(call, 'image');
    return call.name === 'images.delete' && !/^(?:build|next)-/u.test(image)
        ? { offer: fetched(image) }
        : {};
}
