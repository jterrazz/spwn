import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: one device this Mac lets in, as its book lists it: the name this Mac gave it and its key's fingerprint.
export type Device = { readonly fingerprint: string; readonly name: string };

// value: the book of the devices this Mac lets in, read for the name of a key that tried what is not its own.
export type Book = { readonly devices: (context: Context) => Promise<readonly Device[]> };
