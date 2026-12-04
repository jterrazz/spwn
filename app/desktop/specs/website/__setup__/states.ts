/**
 * A state of the reference the desktop draws: the number of its shot, the id of its frame in the reference, what the
 * proof is asked to open on, the width its bar is dragged to when the state is a dragged one, the buttons pressed
 * once it is drawn, in its top `bar` then in its page, what is typed in the field of its page, and the `target` it
 * is recorded from when it is a page the owner accepted as drawn rather than a state of the reference.
 */
export type State = {
    readonly bar?: readonly string[];
    readonly drag?: number;
    readonly id: string;
    readonly number: string;
    readonly press?: readonly string[];
    readonly query: string;
    readonly target?: string;
    readonly type?: string;
};

// value: the states of the reference that are built, in its order, then the targets the owner accepted as drawn
// value: (2026-11-30). A state is added here the day its page is. The states of Agent and OS are not: beta 1.0 draws
// value: each space as one page of the window's own (DECISIONS "beta 1.0 is the Machine domain alone"), so 04, 05,
// value: 19, 20, 34, 35 and 36 left with their records, and no reference was drawn for that page to be measured by.
export const STATES: readonly State[] = [
    { id: 'shell-default', number: '00', query: '?page=machine/overview' },
    { drag: 210, id: 'shell-min', number: '01', query: '?page=machine/overview' },
    { drag: 520, id: 'shell-wide', number: '02', query: '?page=machine/overview' },
    { id: 'shell-collapsed', number: '03', query: '?page=machine/overview&collapsed' },
    { id: 'mac', number: '06', query: '?page=machine/at:This%20Mac' },
    { id: 'mac-remote', number: '07', query: '?page=machine/at:Mac%20mini' },
    { id: 'machine-plugins', number: '09', query: '?page=machine/at:linux-dev/plugins' },
    { id: 'machine-machinefile', number: '10', query: '?page=machine/at:macos-dev/machinefile' },
    { id: 'activity-all', number: '11', query: '?page=machine/activity' },
    { id: 'activity-one', number: '12', press: ['linux-dev'], query: '?page=machine/activity' },
    { id: 'library-tree', number: '13', query: '?page=machine/library' },
    {
        id: 'library-file',
        number: '14',
        query: '?page=machine/library/yours/packs/web-development',
    },
    { id: 'library-shipped', number: '15', query: '?page=machine/library/spwn/packs/agent-ready' },
    {
        id: 'library-copy',
        number: '16',
        press: ['Copy to Yours'],
        query: '?page=machine/library/spwn/packs/agent-ready',
    },
    { id: 'library-source', number: '17', query: '?page=machine/library/studio' },
    { id: 'library-search', number: '18', query: '?page=machine/library', type: 'git' },
    { id: 'devices', number: '21', query: '?page=around/devices' },
    { id: 'permissions', number: '22', query: '?page=around/settings' },
    { id: 'guide', number: '23', query: '?page=around/guide' },
    { bar: ['Inbox, 2 need you'], id: 'inbox', number: '24', query: '?page=machine/overview' },
    { id: 'state-loading', number: '25', query: '?page=machine/activity&variant=loading' },
    { id: 'state-empty', number: '26', query: '?page=machine/activity&variant=empty' },
    { id: 'state-error', number: '27', query: '?page=machine/activity&variant=failed' },
    { id: 'accounts', number: '28', query: '?page=machine/accounts', target: 'accounts' },
    { id: 'awake', number: '29', query: '?page=machine/awake', target: 'awake' },
    {
        id: 'automations',
        number: '30',
        query: '?page=machine/automations',
        target: 'automations',
    },
    { id: 'extensions', number: '31', query: '?page=machine/at:linux-dev', target: 'extensions' },
    { id: 'storage', number: '32', query: '?page=machine/storage', target: 'storage' },
    { id: 'ports', number: '33', query: '?page=machine/ports', target: 'ports' },
];

// value: a part of the window that is measured: its name, where the reference draws it and where the desktop does,
// value: both read inside the frame of the window.
export const PARTS: readonly (readonly [name: string, reference: string, built: string])[] = [
    ['tree-entry', '.nl .ni', '.nl .ni'],
    ['tree-title', '.nl .cap', '.nl .cap'],
    ['tree-note', '.nl .ni .n', '.nl .ni .n'],
    ['place', '.nl .mh', '.nl .mh'],
    ['place-name', '.nl .mh b', '.nl .mh b'],
    ['place-badge', '.nl .mh .bdg', '.nl .mh .ui-badge'],
    ['foot-label', '.nf .eng .lb', '.nf .eng .lb'],
    ['crumb', '.bar .crumb > *', '.bar .crumb > *'],
    ['bar-button', '.bar .ib', '.bar .ib'],
    ['head-tile', '.page .ph .tile', '.page .ph .tile, .page .ui-head .ui-mark'],
    ['head-title', '.page .ph h3', '.page .ph h3, .page .ui-head h3'],
    ['head-badge', '.page .ph .bdg', '.page .ph .ui-badge, .page .ui-head .ui-badge'],
    ['head-line', '.page .ph p', '.page .ph p, .page .ui-head p'],
    [
        'head-button',
        '.page .ph .acts .btn',
        '.page .ph .acts .ui-btn, .page .ui-head .ui-acts .ui-btn',
    ],
    ['head-span', '.page .ph .acts .seg', '.page .ph .acts .ui-seg'],
    ['scope', '.page .scp', '.page .scp'],
    ['scope-option', '.page .scp button', '.page .scp button'],
    ['tab', '.page .tabs .tab', '.page .ui-tab'],
    ['notice', '.page .nb', '.page .ui-notice'],
    ['notice-button', '.page .nb .btn', '.page .ui-notice .ui-btn'],
    [
        'tile',
        '.page .g12 > .card',
        '.page .ui-tiles > .ui-card, .page .ui-cards:not([data-across="1"]) > .ui-card',
    ],
    [
        'tile-title',
        '.page .g12 > .card .k',
        '.page .ui-tiles > .ui-card .ui-quiet, .page .ui-cards:not([data-across="1"]) > .ui-card .ui-quiet',
    ],
    ['tile-figure', '.page .g12 > .card .v', '.page .ui-tiles > .ui-card .ui-figure'],
    ['tile-series', '.page .g12 > .card > .bars', '.page .ui-tiles > .ui-card > .ui-series'],
    ['card', '.page .stack > .card.go', '.page .ui-split .ui-cards > .ui-card'],
    ['card-name', '.page .card b:not(.fr b)', '.page .ui-card-head b, .page .ui-figures b'],
    [
        'card-mark',
        '.page .card .ch > :first-child',
        '.page .ui-cards:not([data-across="1"]) .ui-card-head > :first-child',
    ],
    ['card-badge', '.page .card .ch .bdg', '.page .ui-card-head .ui-badge'],
    ['well', '.page .pv', '.page .ui-well'],
    ['well-says', '.page .pv em', '.page .ui-well em'],
    ['well-series', '.page .pv .bars', '.page .ui-well .ui-series'],
    ['section-title', '.page .st h4', '.page .ui-section h4'],
    ['section-aside', '.page .st > :not(h4)', '.page .ui-title > :not(h4)'],
    ['table', '.page .tbl', '.page .ui-table'],
    ['column', '.page .tbl th', '.page .ui-table th'],
    ['row', '.page .tbl tr', '.page .ui-table tr'],
    ['first-cells', '.page .tbl tr:nth-child(2) td', '.page .ui-table tbody tr:first-child td'],
    ['spark', '.page .tbl .bars', '.page .ui-table .ui-series'],
    ['meter', '.page .tbl .meter', '.page .ui-table .ui-meter'],
    ['meter-fill', '.page .tbl .meter i', '.page .ui-table .ui-meter i'],
    ['badge', '.page .tbl .bdg', '.page .ui-table .ui-badge'],
    ['row-button', '.page .tbl .btn', '.page .ui-table .ui-btn'],
    ['fact', '.page .fx dt', '.page .ui-facts dt'],
    ['fact-value', '.page .fx dd', '.page .ui-facts dd'],
    ['setting', '.page .fr:has(> div > small)', '.page .ui-setting'],
    ['setting-label', '.page .fr > div > b', '.page .ui-setting > div > b'],
    ['setting-detail', '.page .fr > div > small', '.page .ui-setting > div > small'],
    ['choice', '.page .fr > .seg', '.page .ui-setting > .ui-seg'],
    ['choice-option', '.page .fr > .seg button', '.page .ui-setting > .ui-seg button'],
    ['switch', '.page .fr > .tgl', '.page .ui-setting > .ui-switch'],
    ['code', '.page .code', '.page .ui-code'],
    ['words', '.page p.dim', '.page .ui-words'],
    ['files', '.page .lt', '.page .ui-tree'],
    ['files-field', '.page .lt .inp', '.page .ui-tree .ui-field'],
    ['twig', '.page .lt .ni', '.page .ui-twig'],
    ['twig-note', '.page .lt .ni .n', '.page .ui-twig-note'],
    ['beside', '.page .ld', '.page .ui-beside'],
    ['holds', '.page .cr', '.page .ui-held'],
    ['chip', '.page .chip', '.page .ui-chip'],
    ['blank', '.page > .empty', '.page .ui-blank'],
    ['blank-mark', '.page > .empty .tile', '.page .ui-blank-mark'],
    ['blank-title', '.page > .empty b', '.page .ui-blank b'],
    ['blank-button', '.page > .empty .btn', '.page .ui-blank .ui-btn'],
    ['bone', '.page .bone', '.page .ui-bone'],
    ['dropped', '.pop', '.ui-pop'],
    ['over-title', '.pop .cap, .gdr .cap', '.ui-pop .ui-cap, .ui-guide .ui-cap'],
    ['over-row', '.pop .ni, .gdr .ni', '.ui-pop .ui-row, .ui-guide .ui-row'],
    ['guide', '.gdp', '.ui-guide'],
    ['guide-rail', '.gdr', '.ui-guide-rail'],
    ['guide-part', '.gds > *', '.ui-guide-step > *'],
    ['guide-button', '.gds .btn', '.ui-guide-step .ui-btn'],
    ['switch', '.page .tgl', '.page .ui-switch'],
    ['share', '.page .share', '.page .ui-share'],
    ['share-part', '.page .share i', '.page .ui-share i'],
    ['legend', '.page .lg', '.page .ui-legend'],
    ['legend-key', '.page .lg .kd', '.page .ui-legend .ui-shared i'],
];

/**
 * A difference from the reference that was decided, and is not a regression: the states it holds in, every one when
 * it names none; the parts whose geometry it lets differ; the words of the reference it replaces, each with the
 * words the desktop says; whether it lets the words of the page come in another order; and why.
 */
export type Accepted = {
    readonly parts: readonly string[];
    readonly reorders?: true;
    readonly states?: readonly string[];
    readonly why: string;
    readonly words: readonly (readonly [reference: string, built: string])[];
};

// value: the differences decided so far. A row that differs and is under none of them turns its state red.
export const ACCEPTED: readonly Accepted[] = [
    {
        parts: ['foot-label'],
        why: 'A build that draws the demo says so at its foot, where the reference says its engine runs.',
        words: [[' | Engine running', ' | Demo']],
    },
    {
        parts: [],
        states: ['25'],
        why: 'A page being read says so in words under its shapes, where the reference draws its shapes alone: the owner took a page drawn bare for 2 s for one that shows nothing (PLAN-TS amendment 140 (a), QA-REAL part 3 R16). The words lie outside the flow, so every shape keeps its place.',
        words: [[' | Demo', 'Reading Activity… | Demo']],
    },
    {
        parts: ['tree-note'],
        why: 'The notes beside the entries of the tree are what the demo says of the extensions the program lists: the reference notes rows the demo leaves bare, and draws one of its notes wider.',
        words: [],
    },
    {
        parts: ['tree-entry'],
        states: ['03'],
        why: 'Collapsed, the tree keeps the entries it hides at its origin, where the reference moves them off its frame.',
        words: [],
    },
    {
        parts: ['tree-entry14'],
        states: [
            '00',
            '01',
            '02',
            '11',
            '12',
            '13',
            '14',
            '15',
            '16',
            '17',
            '18',
            '21',
            '22',
            '23',
            '24',
            '25',
            '26',
            '27',
            '28',
            '29',
            '30',
            '32',
            '33',
        ],
        why: 'The tree of Machine lists every living extension, Servers included, under the mark its manifest declares (PLAN-TS amendments 140 (b) and 146): the reference lists six, and Servers is drawn last, below them, the entries above it where the reference draws them.',
        words: [],
    },
    {
        parts: ['head-button'],
        states: ['13', '14', '16', '18'],
        why: 'The owner removed Publish and Reveal in Finder from the Library (2026-11-29): publishing waits for the Store, and revealing has no command. A file of yours is headed by its other buttons, moved over to the right edge.',
        words: [['EditPublish', 'Edit']],
    },
    {
        parts: ['table', 'column', 'row', 'first-cells', 'badge', 'row-button'],
        states: ['22'],
        why: 'The table of the reference is wider than its page by 45 pixels, so its last column is cut and a button of it reads "Open System Settin": the desktop holds the table in its page, and every button whole.',
        words: [],
    },
    {
        parts: ['row-button'],
        states: ['22'],
        why: 'The button of Notifications says Allow, the ruling of 2026-11-30: pressing it has the app ask macOS, which lists the app under Notifications only once it asked.',
        words: [['Not askedAskTouch', 'Not askedAllowTouch']],
    },
    {
        parts: ['tab', 'notice', 'notice-button', 'words'],
        states: ['22'],
        why: 'Settings shows the hypervisor and what it rests on under a tab of its own, beside Permissions (the owner, 2026-12-03, PLAN-TS amendment 104): the two tabs sit under the head, and the page below them moves down by their height.',
        words: [['Open the GuideLocal', 'Open the GuidePermissionsHypervisorLocal']],
    },
    {
        parts: ['over-row'],
        states: ['23'],
        why: 'The Guide checks Apple silicon and the free room on the disk of this Mac in a step of its own, before the name (the owner, 2026-12-03, PLAN-TS amendment 102): its rail holds six steps where the reference holds five.',
        words: [],
    },
    {
        parts: ['tile-title', 'card-name'],
        reorders: true,
        states: ['31'],
        why: 'The extensions of a machine are the ones the program lists, in its order: the same cards as the target, each the same size, in another order.',
        words: [],
    },
    {
        parts: [],
        states: ['32'],
        why: 'The tree says plugin for the one installable thing, and no other word: what npm frees is the npm cache, as ruled on 2026-11-30, where the target says the word the border refuses. The words are the text of the record, the plugin and what goes joined.',
        words: [['npmpackage cache', 'npmnpm cache']],
    },
];
