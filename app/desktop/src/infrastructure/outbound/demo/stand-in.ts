import type { PageLine } from '@spwn/extension';

/**
 * What the demo reads of the page of one extension the program lists: the line it says in the card of every
 * machine, and the line it says on a Mac, by the name of the Mac, as a row of its health.
 */
export type StandIn = {
    readonly onMac?: Readonly<Record<string, PageLine>>;
    readonly onMachine?: PageLine;
};

/**
 * What stands in for each extension the program lists, by the name of its page. A proof fixture hands it to the
 * demo, which names no extension.
 */
export type StandIns = Readonly<Record<string, StandIn>>;
