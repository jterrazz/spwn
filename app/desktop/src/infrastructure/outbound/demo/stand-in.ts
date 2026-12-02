import type { Asked, PageDocument, PageLine } from '@spwn/core/extension/display';

/**
 * What the demo reads of the page of one extension the program lists: the line it says in the card of every
 * machine, whether it is on there, which it is unless it says so; the line it says on a Mac, by the name of the Mac,
 * as a row of its health; and the document of the page itself, under what is asked of it, when something stands in
 * for it whole.
 */
export type StandIn = {
    readonly offOnMachine?: true;
    readonly onMac?: Readonly<Record<string, PageLine>>;
    readonly onMachine?: PageLine;
    readonly page?: (asked: Asked) => PageDocument;
};

/**
 * What stands in for each extension the program lists, and for Specs, by the name of its page. A proof fixture
 * hands it to the demo, which names no extension.
 */
export type StandIns = Readonly<Record<string, StandIn>>;
