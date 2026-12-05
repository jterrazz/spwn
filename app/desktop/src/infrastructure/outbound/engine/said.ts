import type { Call } from '../../../application/gateway/engine.ts';

// value: what the window says of a call of the core the engine did, in its own words, never the call's name: what it
// value: became on what it was made on; a call of an extension, which the desktop never names, is said done on what
// value: it was made on (QA-REAL part 3, R13).
const DONE: Readonly<Record<string, (on: string) => string>> = {
    'devices.pair': (on) => `${on} is paired.`,
    'machinefile.apply': (on) => `${on} follows its Machinefile.`,
    'machines.create': (on) => `${on} is made, and stopped.`,
    'machines.delete': (on) => `${on} is deleted.`,
    'machines.start': (on) => `${on} is running.`,
    'machines.stop': (on) => `${on} is stopped.`,
};

// value: what a call was made on, as the window says it: its target, or the name typed for a call made on nothing
// value: named, or This Mac.
function madeOn(call: Call): string {
    if (call.target !== undefined) {
        return call.target;
    }
    return call.confirmed.kind === 'name' ? call.confirmed.name : 'This Mac';
}

/** What the window says of a call the engine did, in its words. */
export function done(call: Call): string {
    const on = madeOn(call);
    return (DONE[call.call] ?? ((made: string) => `Done on ${made}.`))(on);
}

// value: the call the Guide's name step saves the name of this Mac by.
export const NAMING = 'setup.init';

// value: what the window says once the engine kept the name of this Mac, and when its answer holds none (QA-FINAL's R9).
export function named(name: string): string {
    return `This Mac is named ${name} in Spwn.`;
}
export const UNSAVED = 'The name was not saved: the engine answered without the name it keeps.';

/** What the window says of a call no engine answered, in its words, with what the process said. */
export function unmade(call: Call, said: string): string {
    return `Nothing was done on ${madeOn(call)}: the engine did not answer (${said}).`;
}
