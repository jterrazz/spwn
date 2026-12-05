import type { Extension } from '../../../../extension/extension.ts';
import type { Page as Briefed } from '../../../../extension/page.ts';
import type { Opened } from './planned.ts';
import type { Shown as Told } from './spaces.ts';

// value: every page the parts give, as the space that shows the pages of a machine is told it.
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

// value: the calls the pages of the parts and the lists of the spaces declare as acts, each once and in the order of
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

// invariant: a page that says a line of a machine is read through the handle of the part that gave it, scoped by what
// that part declared, as every other reach of a part is.
export function briefsOf(parts: readonly Extension[], opened: Opened): readonly Briefed[] {
    return parts.flatMap((part) =>
        (part.pages ?? []).flatMap((page): readonly Briefed[] => {
            const { brief } = page;
            return brief === undefined
                ? []
                : [
                      {
                          ...page,
                          brief: async (context, machine) =>
                              await brief(context, await opened(part)(context, machine.name())),
                      },
                  ];
        }),
    );
}
