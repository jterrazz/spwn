import { wire } from '../../../kernel/schema/schema.ts';

// value: why nothing can tell whether Spwn made the guest under a name: no identity of it was kept, as in v0.1.0, or it
// could not be compared now.
export type Doubt = 'unkept' | 'unread';

// value: one image this build knows, as this Mac holds it: its name, the system its machines run, where it is fetched
// from, pinned by its digest, and whether it is here; when it was fetched, in UTC, left out when it is not here; and what
// to run when an interrupted build or update left it unfinished.
export type Image = {
    readonly fetched?: string;
    readonly name: string;
    readonly repair?: string;
    readonly source: string;
    readonly state: string;
    readonly system: string;
    readonly unproved?: Doubt;
};

export const image = wire.document('Image', {
    name: wire.text(),
    system: wire.text(),
    source: wire.text(),
    state: wire.text(),
    fetched: wire.sometimes(wire.text()),
    repair: wire.sometimes(wire.text()),
    unproved: wire.sometimes(wire.words('unkept', 'unread')),
});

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

export type Deleted = { readonly name: string };

export const deleted = wire.document('ImageDeleted', { name: wire.text() });
