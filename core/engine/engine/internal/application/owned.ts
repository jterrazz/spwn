import type { Context } from '../../../../kernel/confirmation/context.ts';
import { twoCopies } from '../../contract/uninstall.ts';
import type { Left } from '../../contract/uninstall.ts';

// value: whose the app found is: whether its signature proves it Spwn's, whether this account can take it away, and
// every other copy of it on this Mac, by its path.
export type Whose = {
    readonly copies: readonly string[];
    readonly ours: boolean;
    readonly removable: boolean;
};

const unproved =
    "no signature proves it is Spwn's, so it is kept, with the link of its command; move it to the Trash by hand if it is yours";

// value: why an app this account cannot take away is kept, the one gesture that removes it said last.
function refused(app: string): string {
    const name = app.replace(/\.app$/u, '');
    return `this account does not own its folder or all of it, so this command cannot remove it and keeps it, with the link of its command. Move ${name} to the Trash in Finder`;
}

// value: an install as its app is judged: where the app lies, and who reads whose it is; a reader not handed takes the
// app as its face found it.
type Placed = {
    readonly app: string;
    readonly at: string;
    readonly whose: ((context: Context) => Promise<Whose>) | undefined;
};

// invariant: an app is judged before anything is taken away. With another copy of it on this Mac nothing is, each copy
// named; an app its signature does not prove is Spwn's, or this account cannot take away, is kept with the link of its
// command, and said.
export async function owned<One extends Placed>(
    context: Context,
    install: One,
): Promise<{ readonly left: readonly Left[]; readonly own: One }> {
    const whose = await install.whose?.(context);
    const path = `${install.at}/${install.app}`;
    if (whose !== undefined && whose.copies.length > 0) {
        throw twoCopies.of([path, ...whose.copies].join(' and '));
    }
    if (whose === undefined || (whose.ours && whose.removable)) {
        return { left: [], own: install };
    }
    const why = whose.ours ? refused(install.app) : unproved;
    return { left: [{ path, why }], own: { ...install, apps: undefined } };
}
