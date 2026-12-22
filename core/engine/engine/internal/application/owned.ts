import type { Context } from '../../../../kernel/confirmation/context.ts';
import { twoCopies } from '../../contract/uninstall.ts';
import type { Left } from '../../contract/uninstall.ts';

// value: whose the app found is: whether its signature proves it Spwn's, and every other copy of it on this Mac, by
// its path.
export type Whose = { readonly copies: readonly string[]; readonly ours: boolean };

// value: an install as its app is judged: where the app lies, and who reads whose it is; a reader not handed takes the
// app as its face found it.
type Placed = {
    readonly app: string;
    readonly at: string;
    readonly whose: ((context: Context) => Promise<Whose>) | undefined;
};

// invariant: an app is judged before anything is taken away. With another copy of it on this Mac nothing is, each copy
// named; an app its signature does not prove is Spwn's is kept with the link of its command, and said.
export async function owned<One extends Placed>(
    context: Context,
    install: One,
): Promise<{ readonly left: readonly Left[]; readonly own: One }> {
    const whose = await install.whose?.(context);
    const path = `${install.at}/${install.app}`;
    if (whose !== undefined && whose.copies.length > 0) {
        throw twoCopies.of([path, ...whose.copies].join(' and '));
    }
    if (whose === undefined || whose.ours) {
        return { left: [], own: install };
    }
    const why =
        "its signature does not prove it is Spwn's, so it was kept, with the link of its command; move it to the Trash by hand if it is yours";
    return { left: [{ path, why }], own: { ...install, apps: undefined } };
}
