import { wire } from '@spwn/core/extension';

// value: one folder of a machine's home its tool rebuilds that was not sized, by its path from the home, and why.
export const unread = wire.document('', { folder: wire.text(), why: wire.text() });

// value: why a folder was not sized, one of two words: the machine could not read it, or sizing it took longer than
// the bound.
export const couldNotRead = 'unreadable';
export const tooSlow = 'too-slow';

// value: one folder of a machine's home its tool rebuilds: the plugin it is the cache of, what goes when it is freed,
// and the megabytes it holds. A folder that is not there is no row.
export const rebuildable = wire.document('', {
    plugin: wire.text(),
    goes: wire.text(),
    size: wire.integer(),
});

const names = wire.list(wire.text());

// value: an image fetched for a machine that no image and no build uses any more, which stays on this Mac's disk: where
// it came from, the megabytes it takes when they are known, and whether Spwn is proved to have fetched it. One it is not
// proved to have fetched is named, never freed, and so is one a machine may share the disk of: `machines` names those
// machines, empty when nobody can say which, and its size is left out, since a free of it would give back less.
// `stays` says why a free leaves it and what takes it away, in one clause; left out when a free takes it.
export const leftImage = wire.document('', {
    source: wire.text(),
    ours: wire.bool(),
    size: wire.sometimes(wire.integer()),
    machines: wire.sometimes(names),
    stays: wire.sometimes(wire.text()),
});

// value: the images fetched for the machines of This Mac, used or not: the megabytes their disks take, how many could
// not be sized, and the megabytes a free of them gives back now, which counts none a machine or an image shares, and is
// left out when it is not known.
export const fetchedImage = wire.document('', {
    size: wire.integer(),
    unsized: wire.sometimes(wire.integer()),
    frees: wire.sometimes(wire.integer()),
});

// value: what a machine keeps, in megabytes: its own disk, a Mac's the volume its data is on, the images the host
// keeps, those of its folder and those fetched, left out when those fetched could not be read, never said zero, and
// none for a virtual machine, which keeps none of its own, what of its home its tools rebuild, each folder by the plugin it is the cache of, and the folders of those that were not sized, and why.
// The volume is said of the host alone, as `images.list` names the one each image is on: the two say whether `used`
// holds them. The fetched images left are This Mac's alone, and left out when they could not be read.
export const usage = wire.document('', {
    machine: wire.text(),
    used: wire.integer(),
    free: wire.integer(),
    images: wire.sometimes(wire.integer()),
    fetched: wire.sometimes(fetchedImage),
    rebuilt: wire.list(rebuildable),
    unread: wire.list(unread),
    volume: wire.sometimes(wire.text()),
    left: wire.sometimes(wire.list(leftImage)),
});

export type Unread = { readonly folder: string; readonly why: string };

export type Rebuildable = { readonly plugin: string; readonly goes: string; readonly size: number };

export type LeftImage = {
    readonly source: string;
    readonly ours: boolean;
    readonly size?: number;
    readonly machines?: readonly string[];
    readonly stays?: string;
};

export type FetchedImages = {
    readonly size: number;
    readonly unsized?: number;
    readonly frees?: number;
};

export type Usage = {
    readonly machine: string;
    readonly used: number;
    readonly free: number;
    readonly images?: number;
    readonly fetched?: FetchedImages;
    readonly rebuilt: readonly Rebuildable[];
    readonly unread: readonly Unread[];
    readonly volume?: string;
    readonly left?: readonly LeftImage[];
};
