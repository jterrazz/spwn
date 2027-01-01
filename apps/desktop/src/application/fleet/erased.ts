import { unavailable } from './commands.ts';
import { madeBy } from './family.ts';
import type { Call } from './model.ts';
import { servedOf } from './read.ts';
import { elapsed, gb } from './said.ts';
import type { Shown } from './shown.ts';
import { endsWith } from './underway.ts';
import type { Consequence, Said, View } from './viewed.ts';
import { drawn, machineName, placed, plain, running } from './viewed.ts';

export function rebuilding(id: string): Said {
    return plain(id, { title: 'Rebuild', verb: 'Rebuild', body: unavailable }, { blocked: true });
}

// value: what goes with a machine. A doubt says the disk itself, in its own sentence.
function erasing(view: View, id: string, doubt = false): readonly Consequence[] {
    const { machine } = placed(view, id);
    const disk = servedOf(machine?.disk);
    return doubt
        ? []
        : [
              {
                  text:
                      disk === undefined ? 'Its disk is erased' : `Its ${gb(disk)} disk is erased`,
                  tone: 'bad' as const,
              },
          ];
}

// value: how many machines a question names before it counts the others.
const NAMED = 6;

// value: the machines it made, which stay when it goes.
function staying(view: View, id: string): readonly Consequence[] {
    const names = madeBy(servedOf(placed(view, id).device?.machines) ?? [], id).map(
        ({ name }) => `“${name}”`,
    );
    const shown = names.length > NAMED ? names.slice(0, NAMED - 1) : names;
    const last = shown.length < names.length ? `${names.length - shown.length} more` : shown.at(-1);
    const list = [shown.slice(0, shown.length < names.length ? NAMED : -1).join(', '), last];
    return names.length === 0
        ? []
        : [
              {
                  text: `${names.length === 1 ? 'The machine it made stays' : 'The machines it made stay'}: ${list.filter(Boolean).join(' and ')}`,
                  tone: 'ok' as const,
              },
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
    // value: a sign-in that waits at its page holds nothing: it only ends with the machine.
    const ends = `${endsWith(view.operations, id)} `.trimStart();
    const lead = operation === undefined ? ends : `${word} is running; deleting stops it. `;
    const body =
        operation === undefined
            ? ends
            : `${word} is running (${elapsed(view.now - operation.started)} in); deleting stops it. `;
    const verb = operation === undefined ? 'Delete' : 'Stop and delete';
    return plain(
        id,
        { body: `${why}${body}${end}`.trim(), title: `${verb} ${name}?`, verb },
        {
            consequences: [...erasing(view, id, doubt), ...staying(view, id)],
            danger: true,
            sentence: `${why}${lead}${end}`.trim(),
            typed: name,
            ...drawn(view, id, 'deleted', name),
        },
    );
}

// value: what forgetting a device costs: each machine that runs there with the way to clear it.
function leaving(view: View, id: string): readonly Consequence[] {
    const machines = servedOf(placed(view, id).device?.machines) ?? [];
    return machines.map((one) => ({
        route: `machine/${one.id}/overview`,
        text: `${one.id} runs here`,
        tone: 'warn' as const,
        verb: 'Move or delete it',
    }));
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

// value: the copy downloaded for an image, with its size: it goes too, or why it stays, as the command says it; nothing
// value: when there is none, or when nobody can tell.
function downloadOf(image: string, view: View): string {
    const download = view.images?.find((one) => one.name === image)?.download;
    if (download === undefined) {
        return '';
    }
    const { size, stays } = download;
    const said = size === undefined ? 'whose size is not known' : gb(size);
    return stays === undefined
        ? `The copy downloaded for it goes too, ${said}. `
        : `The copy downloaded for it stays, ${said}: ${stays}. `;
}

// value: what a delete under that name takes, as the engine's contract says it (packages/core/machine/image/contract/images.ts,
// value: `remove`): what an interrupted build or update left, or the image.
function losing(image: string, download: string): string {
    return /^(?:build|next)-/u.test(image)
        ? `What has the name ${image} goes, with its disk. Check that nothing of yours is in it. This cannot be undone.`
        : `${download}If it cannot be fetched or built again, no image is left. Machines already made keep their own disks.`;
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
    const download = downloadOf(image, view);
    const body = doubt ? `${sentence}${download}${kept}` : losing(image, download);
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
