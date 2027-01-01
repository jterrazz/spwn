import { CHANGE } from '../../../../application/fleet/composed.ts';
import { calledOf } from '../../../../application/fleet/erased.ts';
import type { Offer, Ran } from '../../../../application/fleet/gateway.ts';
import { MAKE } from '../../../../application/fleet/making.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { list, text } from '../../../../application/fleet/viewed.ts';
import type { Failure } from '../watched.ts';
import type { Asking } from './asking.ts';
import { unmade } from './making.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { unwritten } from './rewritten.ts';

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
              said:
                  repair?.includes('tart delete') === true
                      ? `Nothing changed: ${subject ?? when}. You can free its name by ${repair}, then try again.`
                      : `Nothing changed: ${subject ?? when}. Rename or delete that guest with Tart, then try again.`,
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
function skillOf(failure: Failure, { said, target }: Asking): Ran | undefined {
    const found = unplaced(failure);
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

// invariant: a plan that changed is read again, for the machines the act had not reached, and asked again before it runs.
function replanned(call: Call, { said, target }: Asking): Ran {
    const machines = list(call, 'machines');
    return {
        kind: 'refused',
        offer: {
            call: {
                inputs: { machines: machines.slice(Math.max(0, machines.indexOf(target))) },
                name: 'machinefile.apply',
            },
            verb: 'Plan again',
        },
        said: `The plan for ${said} changed since you read it. Nothing ran.`,
    };
}

// value: what an apply that was refused offers: its plan read again, or the skill that failed.
function unapplied(call: Call, failure: Failure, asking: Asking): Ran | undefined {
    return failure.code === refusals.planChanged
        ? replanned(call, asking)
        : skillOf(failure, asking);
}

// value: a folder whose closing the disk did not keep is still open, and is closed again.
function stillOpen(call: Call, { code }: Failure): Ran | undefined {
    return code === refusals.folderUnkept && call.name === 'sources.remove'
        ? {
              kind: 'refused',
              said: 'The folder is still open: Spwn could not write the change to your disk. If the disk is full, free some space, then close the folder again.',
          }
        : undefined;
}

// value: the acts that write a file, whose every refusal is said in the words of the window.
const UNWRITTEN: ReadonlyMap<string, (failure: Failure) => Ran> = new Map([
    [CHANGE, unwritten],
    [MAKE, unmade],
]);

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
    const unsaid = UNWRITTEN.get(call.name);
    if (unsaid !== undefined) {
        return unsaid(failure);
    }
    return call.name === 'machinefile.apply'
        ? unapplied(call, failure, asking)
        : stillOpen(call, failure);
}

// value: what follows an act that ran: an image deleted can be fetched again, a guest a build or an update left cannot.
export function nextOf(call: Call): { readonly offer?: Offer } {
    const image = text(call, 'image');
    return call.name === 'images.delete' && !/^(?:build|next)-/u.test(image)
        ? { offer: fetched(image) }
        : {};
}
