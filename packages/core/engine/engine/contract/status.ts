import type { Reads } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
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

// value: the engine as it stands to a program that holds too much of it: the same refusal, with what that program is to do
// to be answered again, since no other call holds it up.
export class Crowded extends Mode {
    constructor(repair: string) {
        super({
            code: busy.code,
            repair,
            type: busy.type,
            when: 'one program holds as much of Spwn as it may, and Spwn takes no more from it',
        });
    }
}

// value: an act that waited for a machine and found another one under its name.
export const machineChanged = new Mode({
    code: 'engine.machine-changed',
    repair: 'look with `spwn machines`, and ask again if you mean the machine that has its name now',
    type: refused,
    when: 'the machine this was asked for was deleted while it waited, and another one has its name now: nothing was done',
});

export const readTimeout = new Mode({
    code: 'engine.read-timeout',
    repair: 'try the read again and check the engine log if it keeps timing out',
    type: failed,
    when: 'the engine did not finish the read in time',
});

// value: a call cancelled by the end of the engine while it ran beside the turn: a quit or a restart confirmed over it,
// the subject naming the call and the end.
export const interrupted = new Mode({
    code: 'engine.interrupted',
    repair: 'once Spwn is open again, read what the call was changing, then ask again',
    type: failed,
    when: 'Spwn closed or started again while the call ran, and cancelled it; what it was writing may already have changed',
});

// value: why the last start of the engine was refused, as that engine said it, and what sets it right.
export type Refused = { readonly repair: string; readonly says: string };

// value: whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on, in the
// order Go writes them; with no engine, `refused` and `repair` when its last start was refused;
// `outdated` when the program it runs from was replaced since.
export type Status = {
    readonly open: boolean;
    readonly pid: number;
    readonly outdated?: string;
    readonly refused?: string;
    readonly repair?: string;
    readonly since: string;
    readonly socket: string;
};

const status = wire.document('Status', {
    open: wire.bool(),
    outdated: wire.sometimes(wire.text()),
    pid: wire.number(),
    refused: wire.sometimes(wire.text()),
    repair: wire.sometimes(wire.text()),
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
    // invariant: a machine reads that the engine answers, and nothing of its process or its paths.
    scope: {
        needs: 'machines:view',
        tells: ({ open }) => ({ open, pid: 0, since: '', socket: '' }),
    },
    summary:
        'Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.',
};
