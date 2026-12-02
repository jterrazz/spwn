import { existsSync } from 'node:fs';

// value: what is real in a test: an emulated machine, a cell of the Linux kernel, or a program of the macOS VM under
// the contract convention.
export type Tier = 'cell' | 'contract' | 'emulated';

// value: what a service started for one chain: the handle the chain is handed, and its `reset`, run when the chain
// ends however it ended, which ends what was started and throws what the chain left unsettled. A service that holds
// where a program of the chain runs hands its environment (`env`, a cell's); one that holds programs hands the
// folders to put first on that program's PATH (`path`, a machine's bin).
export interface Started<Handle> {
    readonly env?: Readonly<Record<string, string>>;
    readonly handle: Handle;
    readonly path?: readonly string[];
    readonly reset: () => void;
}

// value: the port every service a specification declares implements: its tier; `start`, once per chain, handed the
// handles of the services started before it; and `end`, once the suite is done, which removes what the run made.
export interface Service<Handle> {
    readonly end: () => void;
    readonly start: (
        started: Readonly<Record<string, unknown>>,
    ) => Promise<Started<Handle>> | Started<Handle>;
    readonly tier: Tier;
}

export type Handles<Services> = {
    readonly [Name in keyof Services]: Services[Name] extends Service<infer Handle>
        ? Handle
        : never;
};

// value: the file the opener of a cell writes for its subject, at a path of the cell alone: its presence says this
// process stands in a cell, whatever a service says of its own tier.
const cellMark = '/run/spwn-box/box.json';

export function inCell(): boolean {
    return existsSync(cellMark);
}

// value: the form every refusal of a service takes: a sentence naming what was asked and what would lift it.
export function refused(sentence: string): Error {
    return new Error(`refused: ${sentence}`);
}
