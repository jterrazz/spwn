import type { Choice } from '@spwn/core/engine/engine/contract/use';
import type { Context } from '@spwn/core/kernel/confirmation/context';

// value: a name a terminal is known by: a plain word, so the place its choice is kept never reaches outside its
// folder.
export const terminalName = /^[\w-]{1,64}$/u;

// value: why a choice was refused when its file is there and is not one whole choice: another may replace it.
export class BrokenError extends Error {
    override readonly name = 'BrokenError';
}

// value: the choices of the terminals, kept by the name of each: the one a terminal made, none when it made none;
// the choice written whole; and the new name of a machine renamed while a choice that names it was held, none when it
// was not. `chosen` says whether any terminal ever chose, asked before a terminal is named, since only a choice needs its
// name. `among` answers the files of the choices of the names asked for, and `forget` takes one of them away.
export type Uses = {
    readonly among: (
        context: Context,
        mine: (name: string) => boolean,
    ) => Promise<readonly string[]>;
    readonly chosen: () => Promise<boolean>;
    readonly forget: (context: Context, file: string) => Promise<void>;
    readonly read: (context: Context, terminal: string) => Promise<Choice | undefined>;
    readonly renamed: (context: Context, machine: string) => Promise<string | undefined>;
    readonly write: (context: Context, terminal: string, choice: Choice) => Promise<void>;
};
