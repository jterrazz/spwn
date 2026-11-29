import type { PageDocument } from '../../../../application/page/document.ts';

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
