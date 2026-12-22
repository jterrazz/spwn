import { cell, plain } from '../ui/view.ts';
import type { Block, View } from '../ui/view.ts';
import { drawn } from './document.ts';
import { held, list, text } from './read.ts';

// value: what one extension alone is told with: what turning it off there would do, then the choice at each level.
function alone(one: unknown): readonly Block[] {
    const off = list(one, 'off').map((said) => plain(String(said)));
    const choices = Object.entries(held(one, 'choices') ?? {});
    return [
        ...(off.length === 0
            ? []
            : [
                  { kind: 'heading' as const, text: cell('turning it off', 'strong') },
                  { kind: 'lines' as const, lines: off },
              ]),
        ...(choices.length === 0
            ? []
            : [
                  { kind: 'heading' as const, text: cell('choices', 'strong') },
                  {
                      fields: choices.map(([level, on]) => ({
                          label: level,
                          value: plain(String(on)),
                      })),
                      kind: 'fields' as const,
                  },
              ]),
    ];
}

// invariant: the table of `extensions state` answers what is on, and where that was decided, and nothing longer: why
// one is not read is a line under it, and what turning one off would do is said only of an extension asked alone.
export function stood(document: unknown): View {
    const extensions = list(document, 'extensions');
    const why = extensions
        .filter((one) => text(one, 'says') !== '')
        .map((one) => cell(`${text(one, 'name')}: ${text(one, 'says')}`, 'warn'));
    const head = drawn({
        machine: text(document, 'machine'),
        stopped: held(document, 'stopped'),
        file: text(document, 'file'),
        unread: list(document, 'unread'),
    });
    return {
        blocks: [
            ...head.blocks,
            { kind: 'heading', text: cell('extensions', 'strong') },
            {
                columns: ['extension', 'state', 'from'],
                kind: 'table',
                rows: extensions.map((one) => [
                    cell(text(one, 'name'), 'strong'),
                    plain(text(one, 'state')),
                    cell(text(one, 'from'), 'muted'),
                ]),
            },
            ...(why.length === 0 ? [] : [{ kind: 'lines' as const, lines: why }]),
            ...(extensions.length === 1 ? alone(extensions[0]) : []),
        ],
    };
}
