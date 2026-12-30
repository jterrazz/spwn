import type { Extension } from '../../../../extension/extension.ts';
import type { Page } from '../../../../extension/page.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { lent } from '../../../host/host.ts';
import { switchedOn } from './active.ts';
import type { Gate } from './active.ts';
import type { Shown as Told } from './machinery.ts';
import type { Opened } from './planned.ts';

// value: every page the parts give, as the machinery that shows the pages of a machine is told it.
export function toldOf(parts: readonly Extension[]): readonly Told[] {
    return parts.flatMap((part) =>
        (part.pages ?? []).map((page) => ({
            call: page.answers,
            code: page.code ?? '',
            icon: page.icon,
            id: page.id,
            order: page.order,
            pattern: page.pattern,
            title: page.title,
        })),
    );
}

// value: the calls the pages of the parts and the lists of the machinery declare as acts, each once and in the order of
// their names.
export function actsOf(
    parts: readonly Extension[],
    lists: readonly { readonly acts?: readonly string[] }[] = [],
): readonly string[] {
    const acts = [
        ...parts.flatMap((part) => (part.pages ?? []).flatMap((page) => page.acts ?? [])),
        ...lists.flatMap((list) => list.acts ?? []),
    ];
    return [...new Set(acts)].toSorted();
}

// value: a page that says a line of a machine, and whether its part is on there.
export type Briefed = Page & {
    readonly on?: (context: Context, machine: string) => Promise<boolean>;
};

// invariant: a page that says a line of a machine is read through the handle of the part that gave it, scoped by what
// that part declared, as every other reach of a part is, and says whether its part is on there: the overview reads no
// line of a part that is off.
export function briefsOf(
    parts: readonly Extension[],
    opened: Opened,
    switches: Gate['switches'],
): readonly Briefed[] {
    return parts.flatMap((part) =>
        (part.pages ?? []).flatMap((page): readonly Briefed[] => {
            const { brief } = page;
            return brief === undefined
                ? []
                : [
                      {
                          ...page,
                          brief: async (context, machine) =>
                              await lent(
                                  part.name,
                                  await opened(part)(context, machine.name()),
                                  async (own) => await brief(context, own),
                              ),
                          on: async (context, machine) =>
                              !switches.holds(part.name) ||
                              (await switchedOn(switches, context, part.name, machine)),
                      },
                  ];
        }),
    );
}
