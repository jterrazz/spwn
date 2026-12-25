import type { Fresh } from '../../../kernel/call/call.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';

// value: a read of the engine's own, such as a check of a machine: its name, how long its word is worth, and what
// reads it for a key, which tells what it is read of.
export type Own<T> = {
    readonly fresh: Fresh;
    readonly name: string;
    readonly read: (context: Context, key: string) => Promise<T>;
};

// value: what is said of such a read: its last word and when it was read, by the wall clock; or, once that is too old to
// say and no newer one could be read, why, and when the last one was, if any ever was.
export type Word<T> =
    | { readonly at: number; readonly said: T }
    | { readonly failure: Error; readonly since?: number | undefined };

// value: what says the word of such a read, for each key.
export type Worded<T> = (context: Context, key: string) => Promise<Word<T>>;

export type Last = <T extends object>(own: Own<T>) => Worded<T>;
