import type { Extension } from '../../../../extension/extension.ts';
import type { Router } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { fits, sound } from '../../../../kernel/page/document.ts';
import type { Document } from '../../../../kernel/page/document.ts';
import { every, offers, reads } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { appliesTo } from './kinds.ts';
import type { Systems } from './kinds.ts';
import type { Switches } from './switches.ts';

// value: a page that lists what a brick of a space keeps, read once for its whole space and never for a machine: its
// id, its title, the mark of its entry, its place in its group, the space and the group of its tree that list it, the
// pattern it is laid out in, the call that answers it, asked as any brick asks another, and the presenter that folds
// that answer into its document. A list whose brick does not answer it yet says no call: its entry is listed and
// nothing reads it. A list that `opens` a thing under its name, as the Library opens one of its files, is asked with
// what a longer name holds past its own, none for its own page; and the calls its buttons make are the `acts` it
// declares, none when it offers no act.
export type List = {
    readonly acts?: readonly string[];
    readonly answer?: (context: Context, peers: Router, opened: string) => Promise<unknown>;
    readonly blocks: (answer: string) => Document;
    readonly group: string;
    readonly id: string;
    readonly mark: string;
    readonly opens?: boolean;
    readonly order: number;
    readonly pattern: string;
    readonly space: string;
    readonly title: string;
};

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: a list is read as a page of a part is: its call is asked, its answer is written as the wire writes it,
// and its presenter is handed those bytes alone; a document that is not sound, that its pattern does not hold, or
// whose button makes a call the list does not declare as an act, is refused here and reaches no face.
function whole(list: List, peers: Router): Shown['whole'] {
    const { answer } = list;
    if (answer === undefined) {
        return undefined;
    }
    return async (context, opened) => {
        const written = marshal(await answer(context, peers, opened));
        let document: Document;
        try {
            document = list.blocks(written);
        } catch (error) {
            throw new Error(`the presenter of the page ${list.id}: ${wordsOf(error)}`, {
                cause: error,
            });
        }
        const wrong = sound(document) || fits(document, list.pattern);
        if (wrong !== '') {
            throw new Error(`the page ${list.id}: ${wrong}`);
        }
        const refusal = offers(list.id, list.acts ?? [], document);
        if (refusal !== undefined) {
            throw refusal;
        }
        return document;
    };
}

// invariant: a page is listed on a machine where its part applies to the machine's kind and is on; a part of a space,
// which no switch turns, is on everywhere its kind allows; a switch that cannot be read lists the page, since the tree
// never fails on what could not be read.
function switched(
    switches: Switches,
    part: Extension,
    systems: Systems,
): { readonly on?: (context: Context, machine: string) => Promise<boolean> } {
    if (!switches.holds(part.name)) {
        return part.runsOn === undefined
            ? {}
            : {
                  on: async (context, machine) =>
                      await appliesTo(context, part, machine, systems),
              };
    }
    const turned = async (context: Context, machine: string): Promise<boolean> => {
        if (!(await appliesTo(context, part, machine, systems))) {
            return false;
        }
        try {
            return await switches.turnedOn(context, machine, part.name);
        } catch {
            return true;
        }
    };
    return { on: turned };
}

function spaced(part: Extension): { readonly space?: string } {
    return part.space === undefined ? {} : { space: part.space };
}

// value: the pages of one part, each read through the handle of who gave it and listed where its part is on, and the
// pages of its outline, listed and read by nothing.
export function shownOf(
    part: Extension,
    open: Open,
    switches: Switches,
    systems: Systems,
): readonly Shown[] {
    const given = (part.pages ?? []).map((page): Shown => {
        const read = reads(part, page, open);
        const across = every(part, page, open);
        return {
            icon: page.icon,
            id: page.id,
            order: page.order,
            title: page.title,
            ...switched(switches, part, systems),
            ...spaced(part),
            ...(read === undefined ? {} : { read }),
            ...(across === undefined ? {} : { every: across }),
        };
    });
    const outlined = (part.outline?.pages ?? []).map((page): Shown => ({
        icon: page.icon,
        id: page.id,
        order: page.order,
        outline: true,
        title: page.title,
        ...spaced(part),
    }));
    return [...given, ...outlined];
}

// value: the entries of the tree the lists of the spaces give, each read once for its whole space.
export function listed(lists: readonly List[], peers: Router): readonly Shown[] {
    return lists.map((list): Shown => {
        const read = whole(list, peers);
        return {
            group: list.group,
            icon: list.mark,
            id: list.id,
            order: list.order,
            space: list.space,
            title: list.title,
            ...(list.opens === true ? { opens: true } : {}),
            ...(read === undefined ? {} : { whole: read }),
        };
    });
}
