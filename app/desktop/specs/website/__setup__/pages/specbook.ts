import type { Asked, PageDocument, Twig } from '@spwn/core/extension/display';

import { badge, count, dotted, quiet } from '../../../../src/infrastructure/outbound/demo/cells.ts';

// value: the folders of the specs the reference draws, each with how many specs it holds, how many fail, and the
// value: specs of the one that is unfolded.
const FOLDERS: readonly {
    readonly failing: number;
    readonly holds: number;
    readonly name: string;
    readonly specs: readonly { readonly failing: number; readonly name: string }[];
}[] = [
    { failing: 0, holds: 42, name: 'borders', specs: [] },
    { failing: 0, holds: 18, name: 'store', specs: [] },
    {
        failing: 2,
        holds: 3,
        name: 'window',
        specs: [
            { failing: 1, name: 'library.spec' },
            { failing: 1, name: 'pages.spec' },
            { failing: 0, name: 'shell.spec' },
        ],
    },
];

const OPEN = 'window/library.spec';

// invariant: a folder is unfolded when it is the one asked, the folder of the spec that is open before anything is
// invariant: asked, or when something is sought; a spec that what is sought does not name is not listed.
function tree(asked: Asked): Twig[] {
    const sought = (asked.sought ?? '').toLowerCase();
    return FOLDERS.flatMap((folder): Twig[] => {
        const found = folder.specs.filter(
            (spec) => sought === '' || spec.name.toLowerCase().includes(sought),
        );
        if (sought !== '' && found.length === 0) {
            return [];
        }
        const unfolded =
            sought !== '' ||
            (asked.unfolded === undefined
                ? OPEN.startsWith(`${folder.name}/`)
                : asked.unfolded === folder.name);
        const failing = folder.failing > 0;
        return [
            {
                current: false,
                deep: 0,
                id: folder.name,
                label: `${folder.name}/`,
                note: {
                    amount: count(failing ? folder.failing : folder.holds),
                    urgent: failing,
                },
                unfolded,
            },
            ...(unfolded
                ? found.map((spec): Twig => {
                      const id = `${folder.name}/${spec.name}`;
                      return {
                          current: id === OPEN,
                          deep: 2,
                          id,
                          label: spec.name,
                          ...(spec.failing > 0
                              ? { note: { amount: count(spec.failing), urgent: true } }
                              : {}),
                      };
                  })
                : []),
        ];
    });
}

/**
 * The Specs of the OS, as the reference draws them: the tree of the specs that prove the stack, beside the one that
 * is open, read as a story, each step in the tone the last run left it in, over what that run was.
 */
export function specbook(asked: Asked): PageDocument {
    return {
        actions: [],
        blocks: [
            {
                beside: {
                    actions: [],
                    blocks: [
                        {
                            aside: { kind: 'badge', text: '1 of 4 failing', tone: 'bad' },
                            items: [
                                { label: 'Given the Machine Library with 26 files', tone: 'ok' },
                                { label: 'When the kind Packs is folded', tone: 'ok' },
                                {
                                    label: 'Then the tree shows 4 kinds',
                                    tone: 'bad',
                                    value: badge('bad', 'saw 5'),
                                },
                                {
                                    label: 'And the folded kind keeps its count',
                                    tone: 'plain',
                                    value: quiet('not reached'),
                                },
                            ],
                            kind: 'list',
                            title: OPEN,
                        },
                        {
                            facts: [
                                { label: 'When', value: quiet('14:02 · 4 min ago') },
                                { label: 'Took', value: quiet('1.8 s') },
                                { label: 'On', value: dotted('blue', 'linux-dev') },
                                { label: 'Suite', value: quiet('window · 61 of 63 passing') },
                            ],
                            kind: 'facts',
                            title: 'Last run',
                        },
                    ],
                    label: '',
                    mark: '',
                    says: '',
                },
                kind: 'browser',
                none: 'No spec has that name.',
                rows: tree(asked),
                sought: { label: 'Find a check', text: asked.sought ?? '' },
            },
        ],
        none: 'A spec appears here as soon as one is written.',
        says: 'What proves the stack, each spec read as a story with what the last run saw',
    };
}
