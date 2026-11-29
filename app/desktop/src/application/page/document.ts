import type { Block } from './block.ts';
import type { Action, Pick } from './value.ts';

export type {
    Block,
    Brief,
    Card,
    Panel,
    Part,
    Preview,
    Tile,
    Twig,
    Written,
} from './block.ts';
export type {
    Action,
    Aside,
    Asks,
    Cell,
    Outcome,
    Pick,
    Quantity,
    Reading,
    Series,
    Tone,
    Unit,
} from './value.ts';

/**
 * The document of a page: the sentence under its name, the `actions` of its head, the first the one that leads, a
 * `span` picked beside them, a `scope` picked under them and the `tabs` it is cut in when it has some, its body as
 * blocks, in the order they are drawn, and `none`, what it says of itself while it holds no block.
 */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly none?: string;
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
    readonly tabs?: Pick;
};

/**
 * What the engine answers for a page: `absent` when it gives no document for it; `loading` while it has not read it;
 * `unread` when it refused, `why` in its own words when it gave some and `marked` the mark it left when it gave
 * one; `unanswered` when it said nothing for `after` seconds, with the document it gave last when it gave one and
 * the `remedy`, the call that would bring an answer back, when who answers knows one; `read` with the document,
 * `at` the instant the engine read it, as the engine wrote it, when it gave one, and `kept` when the engine has
 * stopped answering since, so the document is the one read last.
 */
export type PageRead =
    | {
          readonly after: number;
          readonly document: PageDocument | undefined;
          readonly remedy: Action | undefined;
          readonly state: 'unanswered';
      }
    | {
          readonly at: string | undefined;
          readonly document: PageDocument;
          readonly kept: boolean;
          readonly state: 'read';
      }
    | {
          readonly marked: string | undefined;
          readonly state: 'unread';
          readonly why: string | undefined;
      }
    | { readonly state: 'absent' }
    | { readonly state: 'loading' };
