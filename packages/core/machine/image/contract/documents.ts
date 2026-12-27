import { wire } from '../../../kernel/schema/schema.ts';

// value: why nothing can tell whether Spwn made the guest under a name: no identity of it was kept, as in v0.1.0, or it
// could not be compared now.
export type Doubt = 'unkept' | 'unread';

// value: what repairs a row, as an act on one exact name: `finish` a whole copy or make the image `again`, by
// `images.update`, or by `images.build` when a Machinefile is said, or `delete` the guest of that name alone.
export type Way = {
    readonly act: 'again' | 'delete' | 'finish';
    readonly image: string;
    readonly machinefile?: string;
};

// value: the copy an image was fetched from, with the megabytes it takes, left out when they could not be read. It goes
// with the image, unless `stays` says why it does not, who holds it and what frees it.
export type Download = { readonly size?: number; readonly stays?: string };

const way = wire.document('ImageWay', {
    act: wire.words('finish', 'again', 'delete'),
    image: wire.text(),
    machinefile: wire.sometimes(wire.text()),
});

// value: one image this build knows, as this Mac holds it: its name, the system its machines run, where it is fetched
// from, pinned by its digest, and whether it is here; when it was fetched, in UTC, left out when it is not here; and what
// to run when an interrupted build or update left it unfinished, as a sentence and as the act it says. A guest that is
// not Spwn's has a sentence and no act.
export type Image = {
    // value: what its delete does to that copy, left out when there is none here or nobody can tell.
    readonly download?: Download;
    readonly fetched?: string;
    // value: the names of the machines of this Mac made from it, empty when none is; left out when their records could not
    // be read, so nobody takes an image in use for one that may go.
    readonly machines?: readonly string[];
    readonly name: string;
    // value: the megabytes it takes on the disk of this Mac, to the gigabyte, and the volume it is on, as `storage.show`
    // names one; each left out when it was not measured, never zero.
    readonly size?: number;
    readonly volume?: string;
    readonly repair?: string;
    readonly source: string;
    readonly state: string;
    readonly system: string;
    // value: the mark of the doubt about the guest of that name, the one the refusal of its delete or of its update carries:
    // sent back as `seen` with the name typed, it counts for that very guest alone.
    readonly doubt?: string;
    readonly unproved?: Doubt;
    readonly way?: Way;
};

const names = wire.list(wire.text());

const download = wire.document('ImageDownload', {
    size: wire.sometimes(wire.integer()),
    stays: wire.sometimes(wire.text()),
});

export const image = wire.document('Image', {
    name: wire.text(),
    system: wire.text(),
    source: wire.text(),
    state: wire.text(),
    fetched: wire.sometimes(wire.text()),
    repair: wire.sometimes(wire.text()),
    unproved: wire.sometimes(wire.words('unkept', 'unread')),
    doubt: wire.sometimes(wire.text()),
    way: wire.sometimes(way),
    machines: wire.sometimes(names),
    size: wire.sometimes(wire.integer()),
    volume: wire.sometimes(wire.text()),
    download: wire.sometimes(download),
});

// value: why nothing can tell whose the guest under a name is, and the mark a person is asked about it by; both or none.
export type Doubted = Pick<Image, 'doubt' | 'unproved'>;

export type Images = { readonly images: readonly Image[] };

export const images = wire.document('Images', { images: wire.list(image) });

export type Updated = { readonly current: readonly string[]; readonly fetched: readonly string[] };

export const updated = wire.document('Updated', {
    fetched: wire.list(wire.text()),
    current: wire.list(wire.text()),
});

export type Built = { readonly built: readonly string[]; readonly current: readonly string[] };

export const built = wire.document('Built', {
    built: wire.list(wire.text()),
    current: wire.list(wire.text()),
});

// value: the image deleted, and the copy downloaded for it: gone, or still here with why.
export type Deleted = { readonly download?: Download; readonly name: string };

export const deleted = wire.document('ImageDeleted', {
    name: wire.text(),
    download: wire.sometimes(download),
});
