import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Button } from '../../kernel/page/button.ts';
import type { Document } from '../../kernel/page/page.ts';
import { list, page, read } from './contract/navigation.ts';
import { Navigation } from './internal/application/navigation.ts';
import type { Shown } from './internal/application/shown.ts';

// value: a page a part of the program gave, as the engine hands it: its id, its title, the icon and the place the tree
// lists it under, the space of its part, what reads it for a machine under the span picked, none for a page whose body
// is code, what reads it over every machine of a scope, none for a page read one machine at a time, whether its part
// is on for a machine, none for a part that is on everywhere, and whether its part is an outline, whose page is listed
// and read by nothing yet. A page of a space, which a brick of the core gives and which is read once for its whole
// space, says the group of its space that lists it, and what reads it, none while its brick does not answer it.
export type Page = Shown;

// value: the names of the machines that are there.
export type Machines = (context: Context) => Promise<readonly string[]>;

// value: what the engine collected: every page a part gave, the names of the machines that are there, the ones `here`
// whatever those names answer, and how many things one machine needs from its owner; the page of the place of one
// machine, the one its entry opens, none when no space gives one; the judge of a refusal of the machines, which
// answers the button that would change it, none when it knows none; and the title an entry of a machine says, none for
// a machine said by its name.
export type Given = {
    readonly here?: readonly string[];
    readonly machines?: Machines | undefined;
    readonly needs?: (context: Context, machine: string) => Promise<number>;
    readonly pages: readonly Page[];
    readonly place?: (context: Context, machine: string) => Promise<Document>;
    readonly remedy?: Remedy;
    readonly titled?: Titled;
};

// value: the title the entry of a machine says, read when the tree is; none for a machine said by its name.
export type Titled = (context: Context, machine: string) => Promise<string | undefined>;

// value: the button that would change why the machines could not be listed, asked with the error they were refused
// with; none when the judge knows none.
export type Remedy = (error: unknown) => Button | undefined;

// invariant: the brick is handed what the parts gave and names none of them: the tree, its counts, the list of the
// pages and the read of one are built from that alone.
export function compose(given: Given): readonly Handler[] {
    const navigation = new Navigation({
        pages: given.pages,
        ...(given.here === undefined ? {} : { here: given.here }),
        ...(given.machines === undefined ? {} : { machines: given.machines }),
        ...(given.needs === undefined ? {} : { needs: given.needs }),
        ...(given.place === undefined ? {} : { place: given.place }),
        ...(given.remedy === undefined ? {} : { remedy: given.remedy }),
        ...(given.titled === undefined ? {} : { titled: given.titled }),
    });
    return [
        bind(read, async (context) => await navigation.tree(context)),
        bind(list, async (context) => await navigation.list(context)),
        bind(page, async (context, input) => await navigation.page(context, input)),
    ];
}
