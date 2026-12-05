import type { Files } from '../../engine/system/contract/files.ts';
import { bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { initOf } from './contract/setup.ts';
import { Setup } from './internal/application/setup.ts';
import { Data } from './internal/infrastructure/folders/folders.ts';
import { Owned } from './internal/infrastructure/marker/marker.ts';
import { Names } from './internal/infrastructure/named/named.ts';

// value: what the first run is handed: the shelf of the memory, the home of the owner, the folder of the program's
// data below it, the marker of the account whose engine runs machines of its own, below the home as the machine brick
// reads it, and the one door a folder is opened through.
export type Given = {
    readonly data: string;
    readonly home: string;
    readonly marker: string;
    readonly open: (root: string) => Promise<Files>;
    readonly shelf: Shelf;
};

// value: the store the first run keeps the name of this Mac in, which the engine declares to the memory.
export { store } from './internal/infrastructure/named/named.ts';

// value: the name of this Mac the first run kept, read from the shelf of the memory; found false before it ran.
export function here(shelf: Shelf): (context: Context) => Promise<readonly [string, boolean]> {
    return new Names(shelf).get;
}

// invariant: the first run writes one record of the memory, the folders of the program's data and the marker, and
// nothing else: no file of the owner's own, and a marker he made is kept as it is (plan amendment 156).
export function compose(given: Given): readonly Handler[] {
    const setup = new Setup(
        new Names(given.shelf),
        new Data(given.home, given.data, given.open),
        new Owned(given.home, given.marker, given.open),
    );
    return [
        bindPlan(
            initOf,
            async (context, input) => await setup.init(context, input),
            async (context, input) => await setup.plan(context, input),
        ),
    ];
}
