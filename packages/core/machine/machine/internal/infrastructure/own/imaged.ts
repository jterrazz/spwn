import { calledBy } from '../../../../../kernel/call/caller.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { noImage } from '../../../contract/modes.ts';
import { imageNamed } from '../../domain/machine.ts';
import { folded } from '../../domain/name.ts';
import type { Record } from './record.ts';

// value: what says whether a name is an image and no machine: the records of the machines, and whether Spwn fetched or
// built the image of that name.
export type Imaging = {
    readonly book: Book<Record>;
    readonly knows?: ((context: Context, image: string) => Promise<boolean>) | undefined;
};

// invariant: a hypervisor clones any guest by its name, so a machine that could name another one would read its whole
// disk. What a machine names is an image Spwn fetched or built, and no guest a record holds, a build's among them: a
// record keeps the name of its guest whatever its owner calls it since. The owner may name any guest.
export async function imaged(context: Context, host: Imaging, image: string): Promise<void> {
    imageNamed(image);
    if (calledBy(context) === undefined) {
        return;
    }
    const keys = await host.book.keys(context);
    const held = new Set(keys.map(folded));
    if (held.has(folded(image)) || (await host.knows?.(context, image)) !== true) {
        throw noImage.of(image);
    }
}
