import type { Fresh } from '../../../kernel/call/call.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';

// value: a read of the engine's own, such as a check of a machine: its name, how long its word is worth, and what
// reads it for a key, which tells what it is read of.
export type Own<T> = {
    readonly fresh: Fresh;
    readonly name: string;
    readonly read: (context: Context, key: string) => Promise<T>;
};

// value: the last word of such a read, for each key.
export type Last = <T>(own: Own<T>) => (context: Context, key: string) => Promise<T>;
