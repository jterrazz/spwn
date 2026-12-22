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

// invariant: an act refused for a doubt is offered again under the sentence of that doubt, where its name is typed: the
// invariant: deletion or the update of that image, whichever the engine names in its repair, else nothing. It is
// invariant: offered once, and only for the image the act was about.
function doubted(call: Call, image: string, { repair, subject }: Failure): Offer | undefined {
    const named = /`\S+ images (?<act>delete|update) (?<name>[^\s`]+)/u.exec(repair ?? '')?.groups;
    if (call.unproved || subject?.startsWith(`${image}: `) !== true || named?.name !== image) {
        return undefined;
    }
    return {
        call: { inputs: { image }, name: `images.${named.act ?? ''}`, unproved: true },
        verb: named.act === 'delete' ? 'Look, then delete…' : 'Look, then update…',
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
    if (code === refusals.unproved && image !== '') {
        const offer = doubted(call, image, failure);
        return (
            offer && {
                kind: 'refused',
                offer,
                said: `Nothing changed: Spwn cannot tell whether it made ${image}.`,
            }
        );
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
