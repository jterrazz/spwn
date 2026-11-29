/**
 * A state of the reference the desktop draws: the number of its shot, the id of its frame in the reference, what the
 * proof is asked to open on, the width its bar is dragged to when the state is a dragged one, and the buttons
 * pressed once it is drawn.
 */
export type State = {
    readonly drag?: number;
    readonly id: string;
    readonly number: string;
    readonly press?: readonly string[];
    readonly query: string;
};

// value: the states of the reference that are built, in its order. A state is added here the day its page is.
export const STATES: readonly State[] = [
    { id: 'shell-default', number: '00', query: '?page=machine/overview' },
    { drag: 210, id: 'shell-min', number: '01', query: '?page=machine/overview' },
    { drag: 520, id: 'shell-wide', number: '02', query: '?page=machine/overview' },
    { id: 'shell-collapsed', number: '03', query: '?page=machine/overview&collapsed' },
    { id: 'agent-overview', number: '04', query: '?page=agent/overview' },
    { id: 'os-overview', number: '05', query: '?page=os/overview' },
    { id: 'activity-all', number: '11', query: '?page=machine/activity' },
    { id: 'activity-one', number: '12', press: ['linux-dev'], query: '?page=machine/activity' },
    { id: 'state-loading', number: '25', query: '?page=machine/activity&variant=loading' },
    { id: 'state-empty', number: '26', query: '?page=machine/activity&variant=empty' },
    { id: 'state-error', number: '27', query: '?page=machine/activity&variant=failed' },
];

// value: a part of the window that is measured: its name, where the reference draws it and where the desktop does,
// value: both read inside the frame of the window.
export const PARTS: readonly (readonly [name: string, reference: string, built: string])[] = [
    ['tree-entry', '.nl .ni', '.nl .ni'],
    ['tree-title', '.nl .cap', '.nl .cap'],
    ['tree-note', '.nl .ni .n', '.nl .ni .n'],
    ['foot-label', '.nf .eng .lb', '.nf .eng .lb'],
    ['crumb', '.bar .crumb > *', '.bar .crumb > *'],
    ['bar-button', '.bar .ib', '.bar .ib'],
    ['head-tile', '.page .ph .tile', '.page .ph .tile'],
    ['head-title', '.page .ph h3', '.page .ph h3'],
    ['head-line', '.page .ph p', '.page .ph p'],
    ['head-button', '.page .ph .acts .btn', '.page .ph .acts .ui-btn'],
    ['head-span', '.page .ph .acts .seg', '.page .ph .acts .ui-seg'],
    ['scope', '.page .scp', '.page .scp'],
    ['scope-option', '.page .scp button', '.page .scp button'],
    ['notice', '.page .nb', '.page .ui-notice'],
    ['notice-button', '.page .nb .btn', '.page .ui-notice .ui-btn'],
    ['tile', '.page .g12 > .card', '.page .ui-tiles > .ui-card'],
    ['tile-title', '.page .g12 > .card .k', '.page .ui-tiles > .ui-card .ui-quiet'],
    ['tile-figure', '.page .g12 > .card .v', '.page .ui-tiles > .ui-card .ui-figure'],
    ['tile-series', '.page .g12 > .card > .bars', '.page .ui-tiles > .ui-card > .ui-series'],
    ['section-title', '.page .st h4', '.page .ui-section h4'],
    ['table', '.page .tbl', '.page .ui-table'],
    ['column', '.page .tbl th', '.page .ui-table th'],
    ['row', '.page .tbl tr', '.page .ui-table tr'],
    ['first-cells', '.page .tbl tr:nth-child(2) td', '.page .ui-table tbody tr:first-child td'],
    ['spark', '.page .tbl .bars', '.page .ui-table .ui-series'],
    ['meter', '.page .tbl .meter', '.page .ui-table .ui-meter'],
    ['badge', '.page .tbl .bdg', '.page .ui-table .ui-badge'],
    ['row-button', '.page .tbl .btn', '.page .ui-table .ui-btn'],
    ['blank', '.page > .empty', '.page .ui-blank'],
    ['blank-mark', '.page > .empty .tile', '.page .ui-blank-mark'],
    ['blank-title', '.page > .empty b', '.page .ui-blank b'],
    ['blank-button', '.page > .empty .btn', '.page .ui-blank .ui-btn'],
    ['bone', '.page .bone', '.page .ui-bone'],
];

/**
 * A difference from the reference that was decided, and is not a regression: the states it holds in, every one when
 * it names none; the parts whose geometry it lets differ; the words of the reference it replaces, each with the
 * words the desktop says; and why.
 */
export type Accepted = {
    readonly parts: readonly string[];
    readonly states?: readonly string[];
    readonly why: string;
    readonly words: readonly (readonly [reference: string, built: string])[];
};

// value: the differences decided so far. A row that differs and is under none of them turns its state red.
export const ACCEPTED: readonly Accepted[] = [
    {
        parts: ['foot-label'],
        why: 'A build that draws the demo world says so at its foot, where the reference says its engine runs.',
        words: [['Engine running', 'Demo world']],
    },
    {
        parts: ['tree-entry', 'tree-title', 'tree-note'],
        why: 'The extensions of the tree are the ones the program lists, in its order: the reference lists six of Machine by hand in another order, two of OS the program has not, and none of Agent.',
        words: [],
    },
    {
        parts: [
            'head-title',
            'head-line',
            'tile',
            'tile-title',
            'tile-figure',
            'column',
            'first-cells',
            'badge',
            'row',
        ],
        states: ['04'],
        why: 'Sandboxes replace worlds: a longer word in the tile, the column and the rows that say it.',
        words: [
            ['Worlds', 'Sandboxes'],
            ['worlds', 'sandboxes'],
            ['World', 'Sandbox'],
            ['world-', 'sandbox-'],
        ],
    },
];
