import type { Context } from '../../../../kernel/confirmation/context.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Document } from '../../../../kernel/page/page.ts';

// value: a page a part of the program gave, as the tree lists it and as it is read: its id and title; the mark of its
// entry, the icon its part said; its place among the pages of its space, from 1; the space of the part that gave it,
// none for a part of the core, which is listed first; what reads it for a machine under the span picked, none for a
// page whose body is code; what reads it over every machine of a scope, none for a page read one machine at a time;
// whether its part is on for a machine, none for a part on everywhere; whether its part is an outline, an entry of the
// tree of its space that nothing reads yet; the title of the group of its space that lists it, for a page of a space
// read once for the whole space and never for a machine; and what reads that page once, none for the page of a list
// its brick does not answer yet.
export type Shown = {
    readonly every?: (
        context: Context,
        machines: readonly string[],
        scope: string,
        span: string,
    ) => Promise<Document>;
    readonly group?: string;
    readonly icon: string;
    readonly id: string;
    readonly on?: (context: Context, machine: string) => Promise<boolean>;
    readonly order: number;
    readonly outline?: boolean;
    readonly read?: (context: Context, machine: string, span: string) => Promise<Document>;
    readonly space?: string;
    readonly title: string;
    readonly whole?: (context: Context) => Promise<Document>;
};

export async function isOn(shown: Shown, context: Context, machine: string): Promise<boolean> {
    return shown.on === undefined || (await shown.on(context, machine));
}

// value: whether the page is one of its space, listed in a group of its own, or in the untitled group that opens the
// tree, and never under a machine.
export function isSpaced(shown: Shown): boolean {
    return shown.group !== undefined;
}

// value: the space a page is listed in: its part's, or the Machine space for a part of the core.
export function spaceOf(shown: Shown): string {
    return (shown.space ?? '') === '' ? machineSpace : (shown.space ?? '');
}

export function ordered(pages: readonly Shown[]): readonly Shown[] {
    return pages.toSorted((a, b) => a.order - b.order);
}
