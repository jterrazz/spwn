import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine } from '../domain/machine.ts';
import type { Ground, Word } from '../domain/upheld.ts';

// value: a machine as its record says it: its id, its name, its creation and the last word its owner said of it.
export type Asked = {
    readonly creation: string;
    readonly id: string;
    readonly name: string;
    readonly word?: undefined | Word;
};

// value: what keeps machines running: the clock; the records; the machines as what runs them says them now; the memory
// one is given, in megabytes; what this Mac says of its power and its memory; the start of one, the one its owner's own
// start runs; the word said of one; the line of the journal; and the notice told its owner.
export type Upholds = {
    readonly asked: (context: Context) => Promise<readonly Asked[]>;
    readonly clock: () => Date;
    readonly ground: (context: Context) => Promise<Ground>;
    readonly journal?:
        | ((
              context: Context,
              name: string,
              ended: unknown,
              detail: { readonly actor: 'upkeep' },
          ) => Promise<void>)
        | undefined;
    readonly machines: (context: Context) => Promise<readonly Machine[]>;
    readonly say: (context: Context, id: string, word: Word) => Promise<void>;
    readonly sized: (context: Context, id: string) => Promise<number | undefined>;
    readonly start: (context: Context, id: string) => Promise<unknown>;
    // value: what the last start of a machine has to tell its owner, said once; none when there is nothing.
    readonly told?: ((id: string) => string | undefined) | undefined;
    readonly warn?: ((title: string, body: string) => void) | undefined;
};

// value: whether an extension that may ask it keeps the machine of that id running, as its switch says there.
export type Asks = (context: Context, id: string) => Promise<boolean>;
