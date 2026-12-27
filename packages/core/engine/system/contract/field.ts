import type { Kept } from './enclave.ts';

// value: the hidden field of the door: whether this process runs for the person at the console of this Mac, and what
// that person typed and saved in the one field it shows, which hides it as it is typed and says the reason; the bytes
// answered are the asker's to overwrite. A field that answers no value answers the system's number below zero
// (ECANCELED -89 on macOS when it was closed, or closed itself after a minute; -4 where no field is).
export type FieldDoor = {
    readonly available: () => Promise<boolean>;
    readonly typed: (reason: string) => Promise<Kept<Uint8Array>>;
};
