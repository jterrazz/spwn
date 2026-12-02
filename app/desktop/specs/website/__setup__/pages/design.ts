import type { PageDocument } from '@spwn/core/extension/display';

// value: the colour tokens and the marks the glimpses of the accepted Design page show, in its order.
const COLOURS = [
    'blue',
    'purple',
    'teal',
    'indigo',
    'pink',
    'sky',
    'lilac',
    'slate',
    'ok',
    'warn',
    'bad',
    'busy',
] as const;
const MARKS = [
    'grid',
    'mac',
    'pulse',
    'disk',
    'arrows',
    'key',
    'sun',
    'layers',
    'agent',
    'team',
    'folder',
    'flow',
] as const;

/** The page of Design: three cards, each a glimpse of what it opens. */
export function design(): PageDocument {
    return {
        actions: [],
        blocks: [
            {
                cards: [
                    {
                        label: 'Tokens',
                        line: 'colour, type, space, radius',
                        mark: 'shapes',
                        nested: false,
                        opens: 'os/design/tokens',
                        preview: {
                            colours: COLOURS,
                            kind: 'colours',
                            says: '35 colours · 5 type sizes · 4 radii',
                        },
                    },
                    {
                        label: 'Marks',
                        line: 'the glyphs and what each says',
                        mark: 'pack',
                        nested: false,
                        opens: 'os/design/marks',
                        preview: {
                            kind: 'marks',
                            marks: MARKS,
                            says: '35 marks · 16 px · 1.4 stroke',
                        },
                    },
                    {
                        label: 'Boards',
                        line: 'the rounds, kept',
                        mark: 'image',
                        nested: false,
                        opens: 'os/design/boards',
                        preview: { kind: 'sketch', says: '3 kept · last one 2 days ago' },
                    },
                ],
                kind: 'cards',
                title: '',
            },
        ],
        none: 'A part of the design appears here as soon as one is drawn.',
        says: 'The system the window is drawn with',
    };
}
