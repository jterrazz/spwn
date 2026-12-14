import type { Counted, Decided, Part, State } from '../state.ts';

// invariant: the Guide of the first launch, measured against the owner's mock of 2026-12-14, variant A3: the demo's
// invariant: `guide.html`, which draws the Guide over the demo's own window. The mock reads its state from the words
// invariant: before the `#`, where a state's `demo` cannot name them, so each state is recorded alone, with its own
// invariant: words given to the recorder beside the file and its record taken from a dry run:
// invariant:   graphite:record --states …/states/guide.ts --demo '<demo>/guide.html?<the words of MOCK>' --out <dry>
// invariant: then `<dry>/guide/<id>.*.json` is copied to `reference/guide/`. The built page takes the same words after
// invariant: `?guide` (`__setup__/guided.ts`), drawn over the Command post as the mock is.
// value: the words of the mock each state is recorded from, by its id.
const MOCK = {
    close: 'g=a3&s=3',
    'close-set': 'g=a3&s=3&login=0&notif=granted',
    machines: 'g=a3&s=4&own=1',
    'machines-made': 'g=a3&s=4&own=made',
    name: 'g=a3',
    reach: 'g=a3&s=2',
    'reach-allowed': 'g=a3&s=2&ln=allowed',
    'reach-refused': 'g=a3&s=2&ln=denied',
    ready: 'g=a3&s=4&ln=allowed',
    'ready-missing': 'g=a3&s=4',
} as const;

// value: the sheet and every part of a step, by the mock's own selectors, which the page emits.
const PARTS: readonly Part[] = [
    ['sheet', '.gd-sheet', '.gd-sheet'],
    ['body', '.gd-body', '.gd-body'],
    ['dots', '.gd-dots', '.gd-dots'],
    ['dot', '.gd-dots button', '.gd-dots button'],
    ['who', '.gd-who', '.gd-who'],
    ['ghost', '.gd-who .ghost', '.gd-who .ghost'],
    ['zed', '.gd-zz i', '.gd-zz i'],
    ['named', '.gd-who b', '.gd-who b'],
    ['head', '.gd-head', '.gd-head'],
    ['need', '.gd-need', '.gd-need'],
    ['title', '.gd-head h1', '.gd-head h1'],
    ['said', '.gd-head p', '.gd-head p'],
    ['field', '.gd-field', '.gd-field'],
    ['label', '.gd-field label', '.gd-field label'],
    ['input', '.gd-field input', '.gd-field input'],
    ['hint', '.gd-field small', '.gd-field small'],
    ['facts', '.gd-facts', '.gd-facts'],
    ['fact', '.gd-facts .st', '.gd-facts .st'],
    ['preview', '.gd-pv', '.gd-pv'],
    ['asked', '.gd-pv small', '.gd-pv small'],
    ['prompt', '.gd-pv b', '.gd-pv b'],
    ['pick', '.gd-pv div span', '.gd-pv div span'],
    ['found', '.gd-pv p', '.gd-pv p'],
    ['fall', '.gd-fall', '.gd-fall'],
    ['way', '.gd-fall button', '.gd-fall button'],
    ['tiles', '.gd-picks', '.gd-picks'],
    ['tile', '.gd-picks button', '.gd-picks button'],
    ['icon', '.gd-picks .nic', '.gd-picks .nic'],
    ['choice', '.gd-picks b', '.gd-picks b'],
    ['held', '.gd-picks .st', '.gd-picks .st'],
    ['sum', '.gd-sum', '.gd-sum'],
    ['row', '.gd-sum .row', '.gd-sum .row'],
    ['state', '.gd-sum .st', '.gd-sum .st'],
    ['acts', '.gd-ft', '.gd-ft'],
    ['act', '.gd-ft .btn', '.gd-ft .btn'],
    ['forced', '.gd-foot', '.gd-foot'],
];

// value: the Guide is drawn beside the window, in its own layer, on both sides.
const OVER = '#guide';

// value: the words a step may show, the sentence under the sheet included: the mock's fullest step, Local Network
// value: refused, shows 72.
const SAID: Counted = { inside: OVER, most: 72 };

// value: the mock draws the step that sets the account up with the plain Continue of its first variant, the one
// value: button of A3 left without its arrow; the page says "Continue →" on every step, as A3 does on the others.
const ARROWED: readonly Decided[] = [
    [
        'act',
        'the pill says its arrow, as on every other step of A3: 20 px wider, so Skip sits 20 px left',
    ],
    ['text', 'the pill says "Continue →" where the mock left this one step "Continue"'],
];

function state(id: keyof typeof MOCK, decided: readonly Decided[] = []): State {
    const words = MOCK[id].replace(/^g=a3&?/u, '');
    return {
        counted: SAID,
        decided,
        demo: '/overview',
        id,
        lot: 'guide',
        over: OVER,
        parts: PARTS,
        route: `?guide${words === '' ? '' : `&${words}`}#/overview`,
        widths: [1440, 390],
    };
}

export const STATES: readonly State[] = [
    state('name'),
    state('reach'),
    state('reach-refused'),
    state('reach-allowed'),
    state('close'),
    state('close-set'),
    state('machines'),
    state('machines-made', ARROWED),
    state('ready-missing'),
    state('ready'),
];
