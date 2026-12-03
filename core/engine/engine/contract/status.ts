import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: the engine as it stands to a call it refuses: its one turn held by another call past the bound a call waits,
// or closed by a quit or a restart, the subject saying which.
export const busy = new Mode({
    code: 'engine.busy',
    repair: 'ask again once the call that holds the engine has ended, or once Spwn is open again',
    type: refused,
    when: 'the engine takes no call now',
});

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
