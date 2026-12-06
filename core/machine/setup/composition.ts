import type { Files } from '../../engine/system/contract/files.ts';
import { bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { ask, asks } from '../../kernel/page/button.ts';
import type { Button } from '../../kernel/page/button.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { initOf, ownOf } from './contract/setup.ts';
import type { Judge } from './internal/application/gateway/gateway.ts';
import { Setup } from './internal/application/setup.ts';
import { Data } from './internal/infrastructure/folders/folders.ts';
import { Owned } from './internal/infrastructure/marker/marker.ts';
import { Names } from './internal/infrastructure/named/named.ts';

// value: what the first run and the marker's call are handed: the shelf of the memory, the home of the owner, the
// folder of the program's data below it, the marker of the account whose engine runs machines of its own, below the
// home as the machine brick reads it, the one door a folder is opened through, and the judge of the name the owner
// types, a machine's (plan amendment 193 (3)).
export type Given = {
    readonly data: string;
    readonly home: string;
    readonly judge: Judge;
    readonly marker: string;
    readonly open: (root: string) => Promise<Files>;
    readonly shelf: Shelf;
};

// value: what the judge answers of a name: the name kept, or why it is refused.
export type { Judged } from './internal/application/gateway/gateway.ts';

// value: the store the first run keeps the name of this Mac in, which the engine declares to the memory.
export { store } from './internal/infrastructure/named/named.ts';

// value: the name of this Mac the first run kept, read from the shelf of the memory; found false before it ran.
export function here(shelf: Shelf): (context: Context) => Promise<readonly [string, boolean]> {
    return new Names(shelf).get;
}

// value: the button that makes the marker of the account whose engine runs machines of its own, `setup.own`, which
// asks the owner's yes: the remedy of a read the engine refused for want of it (QA-FIX-8 ruling).
export const owning: Button = ask({
    asks: asks({ kind: 'yes' }),
    call: ownOf.name,
    label: 'Set up this Mac',
    weight: 'primary',
});

// invariant: the first run writes one record of the memory and the folders of the program's data, and nothing else:
// no file of the owner. The marker is written by `setup.own` alone, once the owner said yes, and one he made is kept as
// it is (QA-FIX-8 ruling).
export function compose(given: Given): readonly Handler[] {
    const setup = new Setup(
        new Names(given.shelf),
        new Data(given.home, given.data, given.open),
        new Owned(given.home, given.marker, given.open),
        given.judge,
    );
    return [
        bindPlan(
            initOf,
            async (context, input) => await setup.init(context, input),
            async (context, input) => await setup.plan(context, input),
        ),
        bindPlan(
            ownOf,
            async (context) => await setup.own(context),
            async () => await Promise.resolve(setup.ownPlan()),
        ),
    ];
}
