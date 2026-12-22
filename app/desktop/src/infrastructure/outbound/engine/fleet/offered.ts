import type { Offer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Failure } from '../watched.ts';
import type { Asking } from './asking.ts';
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

// value: the act on an image a refusal names in its repair, whoever that image is.
const namedIn = ({ repair }: Failure) =>
    /`\S+ images (?<act>delete|update) (?<name>[^\s`]+)/u.exec(repair ?? '')?.groups;

// invariant: an act refused for a doubt is offered again under the sentence of that doubt, where its name is typed: the
// invariant: deletion or the update of that image, whichever the engine names in its repair, else nothing. It is
// invariant: offered once, and only for the image the act was about.
function doubted(call: Call, image: string, failure: Failure): Offer | undefined {
    const named = namedIn(failure);
    if (
        call.unproved ||
        failure.subject?.startsWith(`${image}: `) !== true ||
        named?.name !== image
    ) {
        return undefined;
    }
    return {
        call: { inputs: { image }, name: `images.${named.act ?? ''}`, unproved: true },
        verb: named.act === 'delete' ? 'Look, then delete…' : 'Look, then update…',
    };
}

// invariant: a doubt no button answers still says what to do from there, and never asks for a name the window has no
// invariant: place to type, or was given already.
function undecided(call: Call, image: string, failure: Failure): Ran {
    const offer = doubted(call, image, failure);
    const guest = namedIn(failure)?.name ?? image;
    const size = /with its disk of (?<gb>[\d.]+) GB/u.exec(failure.subject ?? '')?.groups?.gb;
    const disk = size === undefined ? '' : ` Its disk is ${size} GB.`;
    if (call.unproved) {
        return {
            kind: 'refused',
            said: `Nothing changed: even with its name typed, Spwn cannot tell whether it made ${guest}.${disk} Rename or delete that guest with Tart, then try again.`,
        };
    }
    const said = `Nothing changed: Spwn cannot tell whether it made ${guest}.${disk}`;
    if (offer !== undefined) {
        return { kind: 'refused', offer, said };
    }
    const command = failure.repair?.split('`')[1];
    return command === undefined
        ? {
              kind: 'refused',
              said: `${said} Rename or delete that guest with Tart, then try again.`,
          }
        : {
              command,
              kind: 'refused',
              said: `${said} If nothing of yours is in it, run this in a terminal:`,
          };
}

// value: the two sizes of a refusal for want of room, in one line; the engine's own sentence when they cannot be read.
function roomOf(image: string, { subject, when }: Failure): string {
    const sizes = /up to (?<needs>\d+) GB.* (?<free>\d+) GB are free/u.exec(subject ?? '')?.groups;
    return sizes === undefined
        ? (subject ?? when)
        : `Not updated: the new copy of ${image} needs up to ${sizes.needs} GB, and ${sizes.free} GB are free.`;
}

// value: the skill a Machinefile could not place, and for which agent, wherever the refusal holds it.
function unplaced(
    failure: Failure,
): undefined | { readonly agent: string; readonly skill: string } {
    const said = [failure.subject, failure.said, failure.when].join(' ');
    const { agent, skill } =
        /place the skill (?<skill>\S+) for (?<agent>\S+) in /u.exec(said)?.groups ?? {};
    if (agent !== undefined && skill !== undefined) {
        return { agent, skill };
    }
    return failure.holds === undefined ? undefined : unplaced(failure.holds);
}

// invariant: a skill that failed is named with what to check, and the retry reads the plan again before it asks.
function skillOf(call: Call, failure: Failure, { said, target }: Asking): Ran | undefined {
    const found = call.name === 'machinefile.apply' ? unplaced(failure) : undefined;
    return (
        found && {
            kind: 'refused',
            offer: {
                call: { inputs: { machines: [target] }, name: 'machinefile.apply' },
                verb: 'Try again…',
            },
            said: `The skill ${found.skill} was not installed for ${found.agent} on ${said}. Check that ${said} can reach the internet, then try again.`,
        }
    );
}

// value: a refusal one act of the window gets out of, said with that act beside it; every other keeps its own words.
export function wayOutOf(call: Call, failure: Failure, asking: Asking): Ran | undefined {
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
        return undecided(call, image, failure);
    }
    if (code === refusals.noRoom && image !== '') {
        return {
            kind: 'refused',
            offer: deletion(image),
            said: roomOf(image, failure),
        };
    }
    return skillOf(call, failure, asking);
}

// value: what follows an act that ran: an image deleted can be fetched again, a guest a build or an update left cannot.
export function nextOf(call: Call): { readonly offer?: Offer } {
    const image = text(call, 'image');
    return call.name === 'images.delete' && !/^(?:build|next)-/u.test(image)
        ? { offer: fetched(image) }
        : {};
}
