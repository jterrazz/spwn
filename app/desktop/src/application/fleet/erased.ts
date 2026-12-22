import { rebuildUnavailable } from './commands.ts';
import { servedOf } from './read.ts';
import { elapsed, gb, plural } from './said.ts';
import type { Consequence, Said, View } from './viewed.ts';
import { drawn, placed, plain, running } from './viewed.ts';

export function rebuilding(id: string): Said {
    return plain(
        id,
        { title: 'Rebuild', verb: 'Rebuild', body: rebuildUnavailable },
        { blocked: true },
    );
}

function erasing(view: View, id: string): readonly Consequence[] {
    const { machine } = placed(view, id);
    const [disk, user] = [servedOf(machine?.disk), servedOf(machine?.user)];
    return [
        ...(user === undefined ? [] : [{ text: `Used by ${user}` }]),
        {
            text: disk === undefined ? 'Its disk is erased' : `Its ${gb(disk)} disk is erased`,
            tone: 'bad',
        },
    ];
}

// value: a delete, which stops the operation running on the machine first when one runs.
export function deleted(view: View, id: string): Said {
    const operation = running(view, id);
    const word = operation?.label.split(' ')[0] ?? '';
    const lead = operation === undefined ? '' : `${word} is running; deleting stops it. `;
    const body =
        operation === undefined
            ? ''
            : `${word} is running (${elapsed(view.now - operation.started)} in); deleting stops it. `;
    const verb = operation === undefined ? 'Delete' : 'Stop and delete';
    return plain(
        id,
        { body: `${body}This cannot be undone.`, title: `${verb} ${id}?`, verb },
        {
            consequences: erasing(view, id),
            danger: true,
            sentence: `${lead}This cannot be undone.`,
            typed: id,
            ...drawn(view, id, 'deleted'),
        },
    );
}

// value: what forgetting a device leaves: each machine that runs there with the way to clear it, each extension set
// value: there.
function leaving(view: View, id: string): readonly Consequence[] {
    const machines = servedOf(placed(view, id).device?.machines) ?? [];
    const extensions = view.extensions ?? [];
    const set = extensions.filter((one) => servedOf(one.levels)?.devices[id] !== undefined);
    const inherit = `${plural(machines.length, 'machine')} inherit${machines.length === 1 ? 's' : ''} it`;
    return [
        ...(machines.length > 0
            ? machines.map((one) => ({
                  route: `machine/${one.id}/overview`,
                  text: `${one.id} runs here`,
                  tone: 'warn' as const,
                  verb: 'Move or delete it',
              }))
            : [{ text: 'No machine runs here', tone: 'ok' as const }]),
        ...set.map((one) => ({
            text: `${one.name} is set here; ${inherit}`,
            tone: machines.length > 0 ? ('warn' as const) : ('ok' as const),
        })),
    ];
}

// value: an unlink, blocked while machines run on the device.
export function unlinked(view: View, name: string, id = name): Said {
    const { device } = placed(view, id);
    const ambiguous = view.devices.filter((one) => !one.local && one.name === name).length > 1;
    return plain(
        id,
        {
            body: ambiguous
                ? 'device.ambiguous: a route and an admission share this name. SSH access is unchanged.'
                : device?.linked === true
                  ? 'Remove the outbound route to this Mac. SSH access is unchanged.'
                  : 'Revoke this device’s admission to Spwn on this Mac. SSH access is unchanged.',
            title: `Unlink ${device?.name ?? id}?`,
            verb: 'Unlink',
        },
        {
            blocked: ambiguous || (servedOf(device?.machines) ?? []).length > 0,
            consequences: servedOf(device?.machines) === undefined ? [] : leaving(view, id),
            danger: true,
            typed: name,
        },
    );
}

// value: what is said of a guest whose maker the engine cannot tell (`unproved`), and only of that one.
const DOUBT = 'Spwn cannot tell whether it made this one: check that nothing of yours is in it.';

// value: what a delete under that name takes, as the engine's contract says it (core/machine/image/contract/images.ts,
// value: `remove`): what an interrupted build or update left, or the image, which Spwn may be unable to tell from
// value: a guest made by hand.
function losing(image: string, unproved: boolean): string {
    if (/^(?:build|next)-/u.test(image)) {
        const doubt = unproved ? 'Spwn cannot tell whether it made this one. ' : '';
        return `What has the name ${image} goes, with its disk. ${doubt}Check that nothing of yours is in it. This cannot be undone.`;
    }
    const byHand = unproved ? ` ${DOUBT}` : '';
    return `If it cannot be fetched or built again, no image is left. Machines already made keep their own disks.${byHand}`;
}

// value: what an interrupted build or update left, as a person says it; its own name is what the delete asks typed.
export function leftName(image: string): string {
    return image.startsWith('build-')
        ? `Unfinished build of ${image.slice('build-'.length)}`
        : image.replace(/^next-/u, 'New copy of ');
}

export function imageDeleted(image: string, view: View, unproved = false): Said {
    const row = view.images?.find((one) => one.name === image);
    const name =
        row?.state === 'interrupted' && leftName(image) !== image
            ? leftName(image).replace(/^./u, (first) => `the ${first.toLowerCase()}`)
            : image;
    return plain(
        image,
        { body: losing(image, unproved), title: `Delete ${name}?`, verb: 'Delete' },
        { danger: true, typed: image },
    );
}

// value: whether an interrupted update left its whole new copy on this Mac, which the next one only puts in place.
const copied = (image: string, view: View): boolean =>
    view.images?.some(
        (one) =>
            one.name === `next-${image}` &&
            one.state === 'interrupted' &&
            one.repair?.includes(` images update ${image}`) === true,
    ) === true;

// invariant: an update replaces the guest under that name, so one Spwn may not have made is named by its person first.
export function imageUpdated(image: string, view: View, unproved = false): Said {
    const whole = copied(image, view);
    const words = whole
        ? { title: `Finish updating ${image}?`, verb: 'Finish' }
        : { title: `Update ${image}?`, verb: 'Update' };
    const body = whole
        ? 'The new copy is already on this Mac; this puts it in place. New machines will start from it. No existing machine changes.'
        : 'New machines will start from its latest version. No existing machine changes.';
    return unproved
        ? plain(
              image,
              { ...words, body: `The image now on this Mac is replaced. ${DOUBT} ${body}` },
              { danger: true, typed: image },
          )
        : plain(image, { ...words, body });
}
