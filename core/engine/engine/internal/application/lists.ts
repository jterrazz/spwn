import type { Router } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { fits, sound } from '../../../../kernel/page/document.ts';
import type { Document } from '../../../../kernel/page/document.ts';
import { offers } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';

// value: a page that lists what a brick of a space keeps, read once for its whole space and never for a machine: its
// id, its title, the mark of its entry, its place in its group, the space and the group of its tree that list it, the
// pattern it is laid out in, the call that answers it, asked as any brick asks another, and the presenter that folds
// that answer into its document. A list whose brick does not answer it yet says no call: its entry is listed and
// nothing reads it.
export type List = {
    readonly answer?: (context: Context, peers: Router) => Promise<unknown>;
    readonly blocks: (answer: string) => Document;
    readonly group: string;
    readonly id: string;
    readonly mark: string;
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
// whose button makes a call, since a list declares no act, is refused here and reaches no face.
function whole(list: List, peers: Router): Shown['whole'] {
    const { answer } = list;
    if (answer === undefined) {
        return undefined;
    }
    return async (context) => {
        const written = marshal(await answer(context, peers));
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
        const refusal = offers(list.id, [], document);
        if (refusal !== undefined) {
            throw refusal;
        }
        return document;
    };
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
            ...(read === undefined ? {} : { whole: read }),
        };
    });
}
