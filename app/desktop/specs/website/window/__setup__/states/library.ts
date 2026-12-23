import type { Part, State } from '../state.ts';

const same = (name: string, selector: string): Part => [name, selector, selector];

// value: the head of every Library page, and the frame's crumbs that name it.
const HEAD: readonly Part[] = [
    same('crumbs', '.top .crumbs'),
    same('heading', '.in .ph h1'),
    same('tab', '.in .tabs [role=tab]'),
];

// value: the gallery: the filter bar, the sections, the shelves and the cards with their parts.
const GALLERY: readonly Part[] = [
    ...HEAD,
    same('search', '.in .fsearch'),
    same('chip', '.in .chiprow .chip'),
    same('section', '.in .sx .sxh h2'),
    same('view', '.in .seg button'),
    same('shelf', '.in .shelf'),
    same('shelf-head', '.in .shh'),
    same('card', '.in .pcard'),
    same('tile', '.in .pcard .htile'),
    same('name', '.in .pcard .pn'),
    same('sentence', '.in .pcard .pd'),
    same('tags', '.in .pcard .tags'),
    same('count', '.in .pcard .cnt'),
    same('preview', '.in .pcard .chip.pv'),
];

const EMPTY: readonly Part[] = [
    ...HEAD,
    same('search', '.in .fsearch'),
    same('chip', '.in .chiprow .chip'),
    same('active', '.in .fbar > .chip.solid'),
    same('empty', '.in .empty'),
    same('empty-verb', '.in .empty .acts > *'),
];

const IMAGES: readonly Part[] = [
    ...HEAD,
    same('section', '.in .sx .sxh h2'),
    same('head-cell', '.in .tbl th'),
    same('cell', '.in .tbl td'),
    same('update', '.in .tbl .btn'),
];

// value: a Machinefile's page: its head, its proof line, its two columns and every row of them.
const MACHINEFILE: readonly Part[] = [
    same('crumbs', '.top .crumbs'),
    same('heading', '.in .ph h1'),
    same('tile', '.in .ph .htile'),
    same('spawn', '.in .ph .acts .btn'),
    same('meta', '.in .mfmeta'),
    same('tag', '.in .mfmeta .tags > *'),
    same('column', '.in .cols .col'),
    same('section', '.in .sx .sxh h2'),
    same('row', '.in .cols .row'),
    same('plan', '.in .plan summary'),
    same('detail', '.in .disc'),
    same('empty', '.in .empty'),
];

// invariant: the System images page has no age of an image to say: the engine and the fixture both say an older image
// invariant: as `older` alone, so the demo's "9 days old" is said "Out of date" until a read serves the age.
const AGE_UNSERVED = [
    'text',
    'the macOS image\'s state word: the demo says "9 days old", a figure the fleet read model does not carry (Image has a state, no age), so the page says "Out of date"; the sidebar says "Away since Dec 10" for the demo\'s "Unreachable"; every other word is the demo\'s',
] as const;

// invariant: the demo's sidebar says a Mac that gives no answer is "Unreachable"; the window says it in one word with
// invariant: one date on every page, "Away since Dec 10".
const AWAY_SAID = [
    'text',
    'the sidebar\'s word for the old Mac mini: the demo says "Unreachable", the window says "Away since Dec 10", the same on every page; every other word is the demo\'s',
] as const;

// invariant: on a phone the demo slides the images table sideways, its names out of sight beside its buttons. The page
// invariant: folds each row instead, so that width is held to its own record. So is the gallery's, whose first card is
// invariant: there as tall as what it says, where the demo leaves its lower half empty.
// invariant: a Machinefile's page says one guardrail a line, where the demo runs them into one sentence: every row under
// invariant: them stands lower than the demo's, so the page is held to its own record at every width.
export const STATES: readonly State[] = [
    {
        budget: 250,
        decided: [AWAY_SAID],
        demo: '/library/gallery',
        id: 'gallery',
        lot: 'library',
        parts: GALLERY,
        route: '#/library/gallery',
        widths: [1440],
    },
    {
        budget: 250,
        decided: [],
        demo: '/library/gallery',
        id: 'gallery-folded',
        lot: 'library',
        parts: GALLERY,
        route: '#/library/gallery',
        source: 'built',
        widths: [390],
    },
    {
        budget: 250,
        decided: [AWAY_SAID],
        demo: '/library/gallery?sector=Design',
        id: 'sector',
        lot: 'library',
        parts: GALLERY,
        route: '#/library/gallery?sector=Design',
        widths: [1440, 390],
    },
    {
        budget: 250,
        decided: [AWAY_SAID],
        demo: '/library/gallery?tag=git',
        id: 'tag',
        lot: 'library',
        parts: EMPTY,
        route: '#/library/gallery?tag=git',
        widths: [1440, 390],
    },
    {
        budget: 250,
        decided: [AGE_UNSERVED],
        demo: '/library/images',
        id: 'images',
        lot: 'library',
        parts: IMAGES,
        route: '#/library/images',
        widths: [1440],
    },
    {
        budget: 250,
        decided: [],
        demo: '/library/images',
        id: 'images-folded',
        lot: 'library',
        parts: IMAGES,
        route: '#/library/images',
        source: 'built',
        widths: [390],
    },
    {
        budget: 250,
        decided: [],
        demo: '/library/webdev',
        id: 'proven',
        lot: 'library',
        parts: MACHINEFILE,
        route: '#/library/webdev',
        source: 'built',
        widths: [1440, 390],
    },
    {
        budget: 250,
        decided: [],
        demo: '/library/design',
        id: 'preview',
        lot: 'library',
        parts: MACHINEFILE,
        route: '#/library/design',
        source: 'built',
        widths: [1440, 390],
    },
];
