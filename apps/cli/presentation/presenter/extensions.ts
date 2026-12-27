import { cell, plain } from '../ui/view.ts';
import type { Block, Cell, View } from '../ui/view.ts';
import { drawn } from './document.ts';
import { held, list, text, yes } from './read.ts';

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

// value: one machine of a choice for every machine: what changed there or stays, then why, and what it still holds.
function reached(one: unknown): readonly Cell[] {
    const state = text(one, 'state');
    const stays = state === 'on' || state === 'off' ? `stays ${state}` : state;
    const holds = text(one, 'held');
    const why = [text(one, 'says'), holds === '' ? '' : `still holds: ${holds}`];
    return [
        cell(text(one, 'machine'), 'strong'),
        plain(yes(one, 'changes') ? `turned ${state}` : stays),
        cell(why.filter((said) => said !== '').join('; '), holds === '' ? 'muted' : 'warn'),
    ];
}

// invariant: a choice for every machine is one short row for each, and each linked Mac it leaves out. When a machine
// still holds what it was to let go, or was not read, the command that asks it again is the last line. The answer for
// one machine is drawn as it is.
export function chosen(verb: 'off' | 'on' | 'unset'): (document: unknown, program: string) => View {
    return (document, program) => {
        const widely = held(document, 'widely');
        if (widely === undefined) {
            return drawn(document);
        }
        const extension = text(document, 'extension');
        const machines = list(widely, 'machines');
        const says = text(widely, 'says');
        const again = machines.some(
            (one) => text(one, 'held') !== '' || text(one, 'state') === 'unread',
        )
            ? [cell(`ask again: \`${program} extensions ${verb} ${extension} --all\``, 'warn')]
            : [];
        const lines = [...(says === '' ? [] : [plain(says)]), ...again];
        const left = list(widely, 'beyond').map((mac) => [
            cell(String(mac), 'strong'),
            plain('left out'),
            cell('a linked Mac keeps its own choices', 'muted'),
        ]);
        return {
            blocks: [
                {
                    fields: [{ label: 'extension', value: cell(extension, 'strong') }],
                    kind: 'fields',
                },
                {
                    columns: ['machine', 'now', ''],
                    kind: 'table',
                    rows: [...machines.map((one) => reached(one)), ...left],
                },
                ...(lines.length === 0 ? [] : [{ kind: 'lines' as const, lines }]),
            ],
        };
    };
}
