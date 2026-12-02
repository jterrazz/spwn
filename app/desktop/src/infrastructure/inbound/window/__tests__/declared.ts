import type { PageDocument, PageRead } from '@spwn/core/extension/display';

/** A page read whose document holds one block of each of the four first kinds: a notice, tiles, briefs, a table. */
export const READ: Extract<PageRead, { readonly state: 'read' }> = {
    at: '2026-11-04T10:00:00Z',
    document: {
        blocks: [
            {
                detail: 'Sign-ins · studio',
                kind: 'notice',
                title: 'npm sign-in fails',
                tone: 'bad',
            },
            {
                kind: 'tiles',
                tiles: [
                    {
                        line: '1 misplaced',
                        reads: { figure: '388', kind: 'said', words: 'GB free' },
                        title: 'Disk',
                    },
                ],
            },
            { briefs: [{ says: '8 ok · 2 updates', title: 'Apps' }], kind: 'briefs', none: '' },
            {
                columns: ['Machine', 'State'],
                kind: 'table',
                none: 'The engine lists no Mac.',
                rows: [
                    [
                        { kind: 'named', label: 'This Mac', mark: 'mac', nested: false },
                        { kind: 'badge', text: 'Engine running.', tone: 'plain' },
                    ],
                    [
                        { kind: 'named', label: 'linux-1', mark: 'blue', nested: true },
                        { kind: 'badge', text: 'Running.', tone: 'ok' },
                    ],
                ],
                title: 'Fleet',
            },
        ],
        says: '2 things need you. The rest is fine.',
    },
    kept: false,
    state: 'read',
};

const GREET = {
    asks: { kind: 'none' },
    call: 'greet.keep',
    kind: 'call',
    weight: 'plain',
} as const;

/** A page read whose document is one form: a choice whose second option is picked, and a switch that is on. */
export const FORMED: Extract<PageRead, { readonly state: 'read' }> = {
    ...READ,
    document: {
        ...READ.document,
        blocks: [
            {
                kind: 'form',
                rows: [
                    {
                        control: {
                            kind: 'choice',
                            options: [
                                { action: { ...GREET, label: 'Off' }, picked: false },
                                { action: { ...GREET, label: '1 h' }, picked: true },
                            ],
                        },
                        detail: 'Once a day',
                        label: 'Greet',
                    },
                    {
                        control: {
                            kind: 'switch',
                            on: true,
                            press: { ...GREET, label: 'Loud', target: 'This Mac' },
                        },
                        detail: 'Otherwise it whispers',
                        label: 'Loud',
                    },
                ],
                title: 'Greeting',
            },
        ],
    },
};

/**
 * A page read whose document declares a call, a way to a page, a span, a scope, and one row of every value the
 * window forms: an instant twelve minutes before the read, a length of time, a series and a share.
 */
export const DECLARED: {
    readonly at: string;
    readonly document: PageDocument;
    readonly kept: false;
    readonly state: 'read';
} = {
    at: '2026-11-04T10:00:00Z',
    document: {
        actions: [
            {
                asks: { kind: 'none' },
                call: 'machines.create',
                kind: 'call',
                label: 'New machine',
                weight: 'primary',
            },
            { kind: 'open', label: 'Add a Mac', page: 'around/devices', weight: 'plain' },
        ],
        blocks: [
            {
                columns: ['Workflow', 'Last run', 'Took', 'CPU', 'Memory'],
                kind: 'table',
                none: 'None.',
                rows: [
                    [
                        { kind: 'text', quiet: false, text: 'release pass' },
                        { at: '2026-11-04T09:48:00Z', kind: 'instant' },
                        { kind: 'duration', seconds: 480 },
                        {
                            amount: { unit: 'percent', value: 38 },
                            kind: 'spark',
                            series: { ceiling: 100, measure: 1, points: [50, 25] },
                        },
                        { amount: { of: 32, unit: 'GB', value: 8 }, kind: 'meter', measure: 2 },
                    ],
                ],
                title: 'Runs',
            },
        ],
        says: 'Two Macs.',
        scope: {
            options: [
                { id: 'all', label: 'All machines' },
                { id: 'mac', label: 'This Mac' },
            ],
            picked: 'all',
        },
        span: {
            options: [
                { id: '6m', label: '6 min' },
                { id: '1h', label: '1 h' },
            ],
            picked: '1h',
        },
    },
    kept: false,
    state: 'read',
};
