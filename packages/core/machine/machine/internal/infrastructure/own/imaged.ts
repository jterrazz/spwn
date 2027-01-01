import { calledBy } from '../../../../../kernel/call/caller.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { noImage } from '../../../contract/modes.ts';
import { imageNamed } from '../../domain/machine.ts';
import { folded } from '../../domain/name.ts';
import type { Record } from './record.ts';

// value: whether Spwn fetched or built the image of a name, `there` once a guest has that name.
export type Knows = (context: Context, image: string, there?: boolean) => Promise<boolean>;

// value: what says whether a name is an image and no machine: the records of the machines, and whether Spwn fetched or
// built the image of that name.
export type Imaging = {
    readonly book: Book<Record>;
    readonly knows?: Knows | undefined;
};

// invariant: a hypervisor clones any guest by its name, so a machine that could name another one would read its whole
// disk. What a machine names is an image Spwn fetched or built, and no guest a record holds, a build's among them: a
// record keeps the name of its guest whatever its owner calls it since. An image this build fetches is one before it is
// here; once a guest has its name, only the record of its fetch says so.
// The owner may name any guest.
export async function imaged(
    context: Context,
    host: Imaging,
    image: string,
    there = false,
): Promise<void> {
    imageNamed(image);
    if (calledBy(context) === undefined) {
        return;
    }
    const keys = await host.book.keys(context);
    const held = new Set(keys.map(folded));
    if (held.has(folded(image)) || (await host.knows?.(context, image, there)) !== true) {
        throw noImage.of(image);
    }
}
