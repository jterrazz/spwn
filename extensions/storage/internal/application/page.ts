import {
    amount,
    ask,
    asks,
    asksName,
    asksYes,
    document,
    gigabytes,
    named,
    pressed,
    quantity,
    share,
    shares,
    strict,
    table,
    text,
    thisMac,
} from '@spwn/core/extension';
import type { Button, Cell, Document, Quantity, Shares, Table } from '@spwn/core/extension';

import { fetchedImages, keeps, listed } from '../../contract/acts.ts';
import { erase, free, move } from '../../contract/storage.ts';
import { couldNotRead, tooSlow, usage } from '../../contract/usage.ts';
import type { LeftImage, Rebuildable, Usage } from '../../contract/usage.ts';
import { goingOf, staysFor } from './left.ts';

// value: what the page says before the folders that were not sized, by why.
const before: Readonly<Record<string, string>> = {
    [couldNotRead]: 'not read',
    [tooSlow]: 'too slow to size',
};

function tenths(megabytes: number): number {
    return Math.round((megabytes / 1024) * 10) / 10;
}

// value: megabytes as the page says them, in gigabytes to a tenth.
function inGigabytes(megabytes: number): Quantity {
    return quantity({ unit: gigabytes, value: tenths(megabytes) });
}

function figure(megabytes: number): string {
    return String(tenths(megabytes));
}

function rebuildRow(cache: Rebuildable): readonly Cell[] {
    return [
        named({ label: cache.plugin, mark: 'plugin' }),
        text({ quiet: true, text: cache.goes }),
        amount({ amount: inGigabytes(cache.size) }),
        pressed({
            action: ask({
                asks: asks({ kind: asksYes }),
                call: free.name,
                label: 'Free',
                waits: 'Waits for storage free to free one plugin alone.',
                weight: 'plain',
            }),
        }),
    ];
}

function eraseRow(machine: string, cache: Rebuildable): readonly Cell[] {
    return [
        named({ label: cache.plugin, mark: 'plugin' }),
        text({ quiet: true, text: listed(cache.plugin) }),
        pressed({
            action: ask({
                arguments: { machine },
                asks: asks({ input: 'plugin', kind: asksName }),
                call: erase.name,
                label: 'Erase data',
                target: cache.plugin,
                weight: 'danger',
            }),
        }),
    ];
}

function aside(read: Usage): string {
    let words = 'by plugin · its tools fetch or build it again';
    for (const why of [couldNotRead, tooSlow]) {
        const folders = read.unread.filter((one) => one.why === why).map((one) => one.folder);
        if (folders.length > 0) {
            words += ` · ${before[why] ?? why}: ${folders.join(', ')}`;
        }
    }
    return words;
}

// invariant: the presenter is pure: it folds what `storage.show` answered into the document of the Storage page as
// the accepted target draws it, in gigabytes: the machine's own disk cut in what was read of it, then what can be
// rebuilt, by plugin. A sum of the caches that lacks a folder says so, in its share and on the button that frees it.
// The images the host keeps are on the host's disk, not this one, so they are no share of it. It
// says nothing the answer did not give: what no read sorted is said so, never named as anyone's, and a folder that
// could not be read or was too slow to size is named under the table, by why, never sized. Whether a disk is nearly
// full is the check's to say, never a share's. The free figure is the disk's alone: a free of no cache is not offered,
// so no "Free 0 GB" stands beside it. Free asks a yes, and is not offered on This Mac, whose `.cache` a free empties
// only once the owner types its name, which a page does not ask; a move takes what nothing rebuilds, so it asks the
// plugin's name typed, which the engine holds against the plugin it moves, as `--confirm` does. A page offers two next
// steps at most, so an erase is the act of a row: since it takes what nothing rebuilds, it is offered in a table of its
// own that says so, never among what can be rebuilt, for each plugin of the answer whose keeps an erase knows, made on
// that plugin, whose name is typed again. Of the fetched images on This Mac, a yes frees the ones Spwn fetched that
// nothing uses, and any other is named with no act. A row frees no plugin alone, since `storage free` frees every cache
// of the machine, so its Free waits.
function actions(read: Usage, caches: number): readonly Button[] {
    const yes = asks({ kind: asksYes });
    const name = asks({ input: 'plugin', kind: asksName });
    const freeing =
        read.machine === thisMac || caches === 0
            ? freeingImages(read)
            : [
                  ask({
                      asks: yes,
                      call: free.name,
                      label: `Free ${figure(caches)} GB${read.unread.length === 0 ? '' : ' or more'}`,
                      target: read.machine,
                      weight: 'primary',
                  }),
              ];
    return [
        ...freeing,
        ask({
            arguments: { machine: read.machine },
            asks: name,
            call: move.name,
            label: 'Move a folder',
            weight: 'plain',
        }),
    ];
}

function freeingImages({ left = [], machine }: Usage): readonly Button[] {
    const going = goingOf(left);
    const sum = going.reduce((all, one) => all + (one.size ?? 0), 0);
    const known = going.every((one) => one.size !== undefined);
    return going.length === 0
        ? []
        : [
              ask({
                  arguments: { folder: fetchedImages, machine },
                  asks: asks({ kind: asksYes }),
                  call: free.name,
                  label: known ? `Free ${figure(sum)} GB of images` : 'Free the images',
                  weight: 'primary',
              }),
          ];
}

function leftRow(one: LeftImage): readonly Cell[] {
    const { size, source } = one;
    return [
        text({ quiet: false, text: source }),
        text({ quiet: true, text: staysFor(one) || 'fetched by Spwn' }),
        size === undefined
            ? text({ quiet: true, text: one.machines === undefined ? 'not sized' : '' })
            : amount({ amount: inGigabytes(size) }),
    ];
}

// value: the fetched images no image uses, drawn only when one is left.
function leftImages({ left = [] }: Usage): readonly Table[] {
    return left.length === 0
        ? []
        : [
              table({
                  aside: text({ quiet: true, text: 'no image or build uses them' }),
                  columns: ['Image', 'Why', 'Size'],
                  none: '',
                  rows: left.map((one) => leftRow(one)),
                  title: 'Fetched images left',
              }),
          ];
}

function parts(read: Usage, caches: number): Shares {
    const cached = inGigabytes(caches);
    const unsorted = inGigabytes(Math.max(read.used - caches, 0));
    const left = inGigabytes(read.free);
    return shares({
        parts: [
            share({
                amount: cached,
                label: read.unread.length === 0 ? 'Caches' : 'Caches, not all sized',
            }),
            share({ amount: unsorted, label: 'Not sorted yet' }),
        ],
        rest: share({ amount: left, label: 'Free' }),
    });
}

function rebuildable(read: Usage): Table {
    const said = text({ quiet: true, text: aside(read) });
    return table({
        aside: said,
        columns: ['Plugin', 'What goes', 'Size', ''],
        none:
            read.unread.length === 0
                ? 'Nothing can be rebuilt.'
                : 'No folder that can be rebuilt was sized.',
        rows: read.rebuilt.map((cache) => rebuildRow(cache)),
        title: 'Can be rebuilt',
    });
}

function erasable(read: Usage): Table {
    const said = text({
        quiet: true,
        text: 'what a plugin keeps in the home · nothing rebuilds it',
    });
    return table({
        aside: said,
        columns: ['Plugin', 'What goes', ''],
        none:
            read.unread.length === 0
                ? 'Nothing to erase.'
                : 'Nothing found to erase, but not every folder was read.',
        rows: read.rebuilt
            .filter((cache) => keeps.some((one) => one.plugin === cache.plugin))
            .map((cache) => eraseRow(read.machine, cache)),
        title: 'Erased for good',
    });
}

export function storage(answer: string): Document {
    const read = strict(answer, usage);
    const caches = read.rebuilt.reduce((sum, cache) => sum + cache.size, 0);
    return document({
        actions: actions(read, caches),
        blocks: [parts(read, caches), rebuildable(read), ...leftImages(read), erasable(read)],
        says: `${read.machine} · ${figure(read.used)} GB used of ${figure(read.used + read.free)} GB`,
    });
}
