import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the way to one far Mac, as whoever dials it hands it: the challenge its door draws for the next hello, that
// hello answered with its own, one frame answered, and the frame that stops the one still waited for, answered after it;
// a way with no such word tells no stop. The transport proves the key this Mac dialed is the one that
// answers; nothing it carries says who asks.
export type Transport = {
    readonly challenge: (context: Context) => Promise<Uint8Array>;
    readonly greet: (context: Context, greeting: Uint8Array) => Promise<Uint8Array>;
    readonly send: (context: Context, frame: Uint8Array) => Promise<Uint8Array>;
    readonly stop?: (context: Context, frame: Uint8Array) => Promise<Uint8Array>;
};

// value: a frame that left with no answer to it: the asker went, or the way was cut, so nobody here knows whether the
// far Mac ran what it asked. A refusal of the far door is never one.
export class UnansweredError extends Error {
    override readonly name = 'UnansweredError';
}
