import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on, in the
// order Go writes them.
export type Status = {
    readonly open: boolean;
    readonly pid: number;
    readonly since: string;
    readonly socket: string;
};

const status = wire.document('Status', {
    open: wire.bool(),
    pid: wire.number(),
    since: wire.text(),
    socket: wire.text(),
});

export const statusOf: Reads<Readonly<Record<never, never>>, Status> = {
    answers: status,
    errors: [],
    example: 'status',
    inputs: {},
    mark: 'reads',
    name: 'engine.status',
    summary:
        'Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.',
};
