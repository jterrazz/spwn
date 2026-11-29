import type { Cell, Preview, Reading, Tone } from '../../../application/page/document.ts';
import { ago, amount, count, gigabytes, percent, plain, series } from './cells.ts';

/** The page of a Mac or a machine of the demo world, from its name. */
export function housed(name: string): string {
    return `machine/at:${name}`;
}

// value: where a check of health leads: a page of the machine, a page an extension contributes, the Library, or a
// value: call made on the machine.
type Way =
    | { readonly call: string; readonly kind: 'call' }
    | { readonly kind: 'extension'; readonly name: string }
    | { readonly kind: 'library' }
    | { readonly kind: 'none' };

/** One check of the health of a house: its state under a tone, what was read, and the button that answers it. */
export type Check = {
    readonly label: string;
    readonly read: string;
    readonly state: string;
    readonly tone: Tone;
    readonly way: Way;
};

/**
 * A Mac or a machine of the reference: its name, the colour it is known by when it is a machine, the Mac it is
 * `on`, what is said under its name, its state, the Machinefile it follows and what is said of it in a card, what
 * its card shows, its figures, its checks and its facts.
 */
export type House = {
    readonly badge: { readonly text: string; readonly tone: Tone };
    readonly carded?: string;
    readonly colour?: string;
    readonly facts: readonly { readonly label: string; readonly value: Cell }[];
    readonly figures?: readonly { readonly reads: Reading; readonly title: string }[];
    readonly follows?: string;
    readonly health: readonly Check[];
    readonly name: string;
    readonly on?: string;
    readonly preview?: Preview;
    readonly says: string;
};

const DAY = 1440;
const NONE: Way = { kind: 'none' };

function fact(label: string, value: Cell): { readonly label: string; readonly value: Cell } {
    return { label, value };
}

function figure(
    title: string,
    reads: Reading,
): { readonly reads: Reading; readonly title: string } {
    return { reads, title };
}

function sized(value: number, of?: number): Reading {
    return { amount: gigabytes(value, of), kind: 'amount' };
}

const RESTING: Reading = { figure: undefined, kind: 'said', words: 'not running' };

const REACHABLE: Check = {
    label: '',
    read: 'answers in 12 ms',
    state: 'Reachable',
    tone: 'ok',
    way: NONE,
};
const DRIFTED: Check = {
    label: 'Open',
    read: '2 lines differ since the last apply',
    state: 'Drifted from its Machinefile',
    tone: 'warn',
    way: { kind: 'library' },
};
const EXPIRED: Check = {
    label: 'Sign in',
    read: 'GitHub · sign in again',
    state: '1 sign-in expired',
    tone: 'warn',
    way: { kind: 'extension', name: 'accounts' },
};

const MAC = [
    fact('Chip', plain('Apple silicon')),
    fact('Memory', amount(gigabytes(32))),
    fact('Disk', amount(gigabytes(412, 994))),
    fact('Machines', amount(count(2, { things: 'running' }))),
];

/** The two Macs and the three machines of the reference, each machine after its Mac. */
export const HOUSES: readonly House[] = [
    {
        badge: { text: 'Online', tone: 'ok' },
        facts: MAC,
        health: [
            {
                label: '',
                read: 'answers on this Mac',
                state: 'Engine running',
                tone: 'ok',
                way: NONE,
            },
            {
                label: 'Open',
                read: 'no keep-awake held',
                state: 'Sleeps normally',
                tone: 'ok',
                way: { kind: 'extension', name: 'awake' },
            },
            { label: '', read: 'no release waits', state: 'Up to date', tone: 'ok', way: NONE },
        ],
        name: 'This Mac',
        says: 'MacBook Pro · macOS 26 · the engine runs here',
    },
    {
        badge: { text: 'Running', tone: 'ok' },
        carded: 'Linux workspace · follows web-workstation',
        colour: 'blue',
        facts: [
            fact('Image', plain('Ubuntu 24.04')),
            fact('CPU', amount(count(4, { things: 'cores' }))),
            fact('Memory', amount(gigabytes(8))),
            fact('Disk', amount(gigabytes(41, 64))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(12 * DAY), kind: 'instant' }),
        ],
        figures: [
            figure('CPU', { amount: percent(22), kind: 'amount' }),
            figure('Memory', sized(6.1, 8)),
            figure('Disk', sized(41, 64)),
        ],
        follows: 'web-workstation',
        health: [REACHABLE, DRIFTED, EXPIRED],
        name: 'linux-dev',
        on: 'This Mac',
        preview: {
            kind: 'series',
            measured: 'CPU',
            series: series(11, 48, { ceiling: 100, measure: 1 }),
            span: 360,
        },
        says: 'Linux workspace · on This Mac · from the template Web workstation',
    },
    {
        badge: { text: 'Running', tone: 'ok' },
        carded: 'macOS workspace · follows design-bench',
        colour: 'purple',
        facts: [
            fact('Image', plain('macOS 26')),
            fact('CPU', amount(count(6, { things: 'cores' }))),
            fact('Memory', amount(gigabytes(12))),
            fact('Disk', amount(gigabytes(63, 80))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(3 * DAY), kind: 'instant' }),
        ],
        figures: [
            figure('CPU', { amount: percent(11), kind: 'amount' }),
            figure('Memory', sized(8.3, 12)),
            figure('Disk', sized(63, 80)),
        ],
        follows: 'design-bench',
        health: [REACHABLE, DRIFTED],
        name: 'macos-dev',
        on: 'This Mac',
        preview: { at: ago(2), kind: 'screen' },
        says: 'macOS workspace · on This Mac · from the template Design bench',
    },
    {
        badge: { text: 'Online', tone: 'ok' },
        facts: MAC,
        health: [
            { ...REACHABLE, read: 'answers in 31 ms' },
            {
                label: 'Open',
                read: 'the always-on policy',
                state: 'Never sleeps',
                tone: 'ok',
                way: { kind: 'extension', name: 'awake' },
            },
        ],
        name: 'Mac mini',
        says: 'Mac mini · always on · reached from This Mac',
    },
    {
        badge: { text: 'Stopped', tone: 'plain' },
        carded: 'Linux workspace · follows agent-host',
        colour: 'teal',
        facts: [
            fact('Image', plain('Ubuntu 24.04')),
            fact('Disk', amount(gigabytes(18, 32))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(9 * DAY), kind: 'instant' }),
        ],
        figures: [figure('CPU', RESTING), figure('Memory', RESTING), figure('Disk', sized(18, 32))],
        follows: 'agent-host',
        health: [
            {
                label: 'Start',
                read: '2 days ago, by you',
                state: 'Stopped',
                tone: 'plain',
                way: { call: 'machines.start', kind: 'call' },
            },
        ],
        name: 'demo',
        on: 'Mac mini',
        preview: { at: ago(2 * DAY), kind: 'rest', says: 'its disk is kept', state: 'Stopped' },
        says: 'Linux workspace · on Mac mini · from the template agent-bench',
    },
];
