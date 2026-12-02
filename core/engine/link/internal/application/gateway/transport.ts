import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the way to one far Mac, as whoever dials it hands it: the challenge its door draws for the next hello, that
// hello answered with its own, and one frame answered. The transport proves the key this Mac dialed is the one that
// answers; nothing it carries says who asks.
export type Transport = {
    readonly challenge: (context: Context) => Promise<Uint8Array>;
    readonly greet: (context: Context, greeting: Uint8Array) => Promise<Uint8Array>;
    readonly send: (context: Context, frame: Uint8Array) => Promise<Uint8Array>;
};
