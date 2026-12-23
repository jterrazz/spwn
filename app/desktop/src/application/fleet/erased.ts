import { unavailable } from './commands.ts';
import type { Call } from './model.ts';
import { servedOf } from './read.ts';
import { elapsed, gb, plural } from './said.ts';
import type { Shown } from './shown.ts';
import type { Consequence, Said, View } from './viewed.ts';
import { drawn, machineName, placed, plain, running } from './viewed.ts';

export function rebuilding(id: string): Said {
    return plain(id, { title: 'Rebuild', verb: 'Rebuild', body: unavailable }, { blocked: true });
}

// value: what goes with a machine. A doubt says the disk itself, in its own sentence.
function erasing(view: View, id: string, doubt = false): readonly Consequence[] {
    const { machine } = placed(view, id);
    const [disk, user] = [servedOf(machine?.disk), servedOf(machine?.user)];
    return [
        ...(user === undefined ? [] : [{ text: `Used by ${user}` }]),
        ...(doubt
            ? []
            : [
                  {
                      text:
                          disk === undefined
                              ? 'Its disk is erased'
                              : `Its ${gb(disk)} disk is erased`,
                      tone: 'bad' as const,
                  },
              ]),
    ];
}

// value: what is not certain of a machine or an image, with what its act would take.
function uncertain(what: string, act: string, disk: number | undefined): string {
    const erased = disk === undefined ? 'its disk' : `its ${gb(disk)} disk`;
    return `Spwn cannot be sure it made ${what}: ${act} it erases ${erased} and everything on it, for good. `;
}

// value: why a machine is asked about again, and what is not certain of it with what would be lost.
function whyAgain({ changed, disk, doubt, name, renamed }: Shown): string {
    return [
        ...(renamed ? [`This machine was renamed ${name}. `] : []),
        ...(changed && !renamed ? ['This machine changed since you were asked. '] : []),
        ...(doubt ? [uncertain('this machine', 'deleting', disk)] : []),
    ].join('');
}

// value: a machine as its question names it, with what is not certain of it and what cannot be undone.
function questioned(view: View, id: string, shown?: Shown) {
    const { machine } = placed(view, id);
    const name = shown?.name ?? machineName(view, id);
    const disk = shown?.disk ?? servedOf(machine?.disk);
    const doubt = shown === undefined ? machine?.proof === 'unproved' : shown.doubt === true;
    const why = whyAgain({
        ...shown,
        name,
        ...(disk === undefined ? {} : { disk }),
        ...(doubt && { doubt }),
    });
    const end = why === '' ? 'This cannot be undone.' : 'Deleting it cannot be undone.';
    return { doubt, end: doubt ? '' : end, name, why };
}

// value: a delete, which stops the operation running on the machine first when one runs. The name typed is the one the
// value: machine is shown by.
export function deleted(view: View, id: string, shown?: Shown): Said {
    const { doubt, end, name, why } = questioned(view, id, shown);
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
        { body: `${why}${body}${end}`.trim(), title: `${verb} ${name}?`, verb },
        {
            consequences: erasing(view, id, doubt),
            danger: true,
            sentence: `${why}${lead}${end}`.trim(),
            typed: name,
            ...drawn(view, id, 'deleted', name),
        },
    );
}

// value: what forgetting a device costs: each machine that runs there with the way to clear it, each extension set
// value: there that one of them inherits. Nothing is said of what costs nothing.
function leaving(view: View, id: string): readonly Consequence[] {
    const machines = servedOf(placed(view, id).device?.machines) ?? [];
    const set = (view.extensions ?? []).flatMap((one) => {
        const levels = servedOf(one.levels);
        const heirs = machines.filter(({ id: machine }) => levels?.machines[machine] === undefined);
        return levels?.devices[id] === undefined || heirs.length === 0
            ? []
            : [{ heirs: heirs.length, name: one.name }];
    });
    return [
        ...machines.map((one) => ({
            route: `machine/${one.id}/overview`,
            text: `${one.id} runs here`,
            tone: 'warn' as const,
            verb: 'Move or delete it',
        })),
        ...set.map(({ heirs, name }) => ({
            text: `${name} is set here; ${plural(heirs, 'machine')} inherit${heirs === 1 ? 's' : ''} it`,
            tone: 'warn' as const,
        })),
    ];
}

// value: an unlink, blocked while machines run on the device.
export function unlinked(view: View, name: string, id = name): Said {
    const { device } = placed(view, id);
    const shown = device?.name ?? id;
    const ambiguous = view.devices.filter((one) => !one.local && one.name === name).length > 1;
    return plain(
        id,
        {
            body: ambiguous
                ? 'device.ambiguous: a route and an admission share this name. SSH access is unchanged.'
                : device?.linked === true
                  ? `This Mac forgets ${shown}. SSH stays as it is.`
                  : `${shown} can no longer reach Spwn on this Mac, and this Mac forgets it. SSH stays as it is.`,
            title: `Unlink ${shown}?`,
            verb: 'Unlink',
        },
        {
            blocked: ambiguous || (servedOf(device?.machines) ?? []).length > 0,
            consequences: leaving(view, id),
            danger: true,
            typed: name,
        },
    );
}

// value: what a delete under that name takes, as the engine's contract says it (core/machine/image/contract/images.ts,
// value: `remove`): what an interrupted build or update left, or the image.
function losing(image: string): string {
    return /^(?:build|next)-/u.test(image)
        ? `What has the name ${image} goes, with its disk. Check that nothing of yours is in it. This cannot be undone.`
        : 'If it cannot be fetched or built again, no image is left. Machines already made keep their own disks.';
}

// value: what an interrupted build or update left, as a person says it; its own name is what the delete asks typed.
export function leftName(image: string): string {
    return image.startsWith('build-')
        ? `Unfinished build of ${image.slice('build-'.length)}`
        : image.replace(/^next-/u, 'New copy of ');
}

// value: an image as its question names it: why it is asked about again, and what is not certain of it with what would be
// value: lost, or nothing when Spwn made it.
function doubted({ inputs, shown, unproved }: Call, view: View, verb: string) {
    const image = String(inputs.image);
    const row = view.images?.find((one) => one.name === image);
    const doubt = shown === undefined ? unproved === true : shown.doubt === true;
    const disk = shown?.disk ?? servedOf(row?.size);
    const again = shown?.changed ? 'This image changed since you were asked. ' : '';
    const what = /^(?:build|next)-/u.test(image) ? 'what is there' : 'this image';
    return { again, doubt, image, sentence: doubt ? uncertain(what, verb, disk) : '' };
}

// value: the same in the middle of a sentence.
export function calledOf(image: string): string {
    const left = leftName(image);
    return left === image ? image : left.replace(/^./u, (first) => `the ${first.toLowerCase()}`);
}

export function imageDeleted(call: Call, view: View): Said {
    const { again, doubt, image, sentence } = doubted(call, view, 'deleting');
    const left = leftName(image);
    const name = calledOf(image);
    const kept = left === image ? 'Machines already made keep their own disks.' : '';
    const body = doubt ? `${sentence}${kept}` : losing(image);
    return plain(
        image,
        { body: `${again}${body}`.trim(), title: `Delete ${name}?`, verb: 'Delete' },
        { danger: true, typed: image },
    );
}

// value: whether an interrupted update left its whole new copy on this Mac, which the next one only puts in place.
const copied = (image: string, view: View): boolean =>
    view.images?.some(
        (one) =>
            one.name === `next-${image}` &&
            one.state === 'interrupted' &&
            one.way?.act === 'finish' &&
            one.way.image === image,
    ) === true;

// invariant: an update replaces the guest under that name, so one Spwn may not have made is named by its person first.
export function imageUpdated(call: Call, view: View): Said {
    const { again, doubt, image, sentence } = doubted(call, view, 'updating');
    const whole = copied(image, view);
    const words = whole
        ? { title: `Finish updating ${image}?`, verb: 'Finish' }
        : { title: `Update ${image}?`, verb: 'Update' };
    if (doubt) {
        const body = `${again}${sentence}No existing machine changes.`;
        return plain(image, { ...words, body }, { danger: true, typed: image });
    }
    const body = whole
        ? 'The new copy is already on this Mac; this puts it in place. New machines will start from it. No existing machine changes.'
        : 'New machines will start from its latest version. No existing machine changes.';
    return plain(image, { ...words, body: `${again}${body}` });
}
