import type { Reads } from '../../../kernel/call/call.ts';

// value: whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on, in the
// order Go writes them.
export type Status = {
    readonly open: boolean;
    readonly pid: number;
    readonly since: string;
    readonly socket: string;
};

export const statusOf: Reads<Readonly<Record<never, never>>, Status> = {
    errors: [],
    example: 'status',
    inputs: {},
    mark: 'reads',
    name: 'engine.status',
    summary:
        'Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.',
};
