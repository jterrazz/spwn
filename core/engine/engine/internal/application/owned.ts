import type { Context } from '../../../../kernel/confirmation/context.ts';
import { twoCopies } from '../../contract/uninstall.ts';
import type { Left } from '../../contract/uninstall.ts';

// value: whose the app found is: whether it runs from a folder no uninstall takes an app from, whether its signature
// proves it Spwn's, whether this account can take it away, and every other copy of it on this Mac, by its path.
export type Whose = {
    readonly apart?: boolean;
    readonly copies: readonly string[];
    readonly ours: boolean;
    readonly removable: boolean;
};

// value: why an app is kept, the link of its command named by its path, and the one gesture that removes it said last.
function keptFor(whose: Whose, app: string, link: string): string {
    const name = app.replace(/\.app$/u, '');
    const gesture = `Move ${name} to the Trash in Finder`;
    const command = `with any link to its command at ${link}`;
    if (whose.apart === true) {
        return `it is not in /Applications or ~/Applications, the only folders this command removes the app from, so it is kept, ${command}. ${gesture}`;
    }
    return whose.ours
        ? `this account does not own its folder or all of it, so this command cannot remove it and keeps it, ${command}. ${gesture}`
        : `no signature proves it is Spwn's, so it is kept, ${command}. If it is yours, move ${name} to the Trash in Finder`;
}

// value: an install as its app is judged: where the app lies, and who reads whose it is; a reader not handed takes the
// app as its face found it.
type Placed = {
    readonly app: string;
    readonly at: string;
    readonly whose: ((context: Context) => Promise<Whose>) | undefined;
};

// invariant: an app is judged before anything is taken away. With another copy of it on this Mac nothing is, each copy
// named; an app its signature does not prove is Spwn's, this account cannot take away or that lies in another folder is kept
// with the link of its command, and said.
export async function owned<One extends Placed>(
    context: Context,
    install: One,
    link: string,
): Promise<{ readonly left: readonly Left[]; readonly own: One }> {
    const whose = await install.whose?.(context);
    const path = `${install.at}/${install.app}`;
    if (whose !== undefined && whose.copies.length > 0) {
        throw twoCopies.of([path, ...whose.copies].join(' and '));
    }
    if (whose === undefined || (whose.ours && whose.removable)) {
        return { left: [], own: install };
    }
    return {
        left: [{ path, why: keptFor(whose, install.app, link) }],
        own: { ...install, apps: undefined },
    };
}
