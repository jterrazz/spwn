import type { Call } from '../../../application/gateway/engine.ts';
import { product } from '../../../application/gateway/shell.ts';

// value: what the window says of a call of the core the engine did, in its own words, never the call's name: what it
// value: became on what it was made on; a call of an extension, which the desktop never names, is said done on what
// value: it was made on, and done alone when it was made on nothing named (QA-REAL part 3, R13; QA-FINAL-B's F3).
// value: the setup of this Mac names the app the window is drawn in (plan amendment 191).
const DONE: Readonly<Record<string, (on: string, app: string) => string>> = {
    'devices.pair': (on) => `${on} is paired.`,
    'machinefile.apply': (on) => `${on} follows its Machinefile.`,
    'machines.create': (on) => `${on} is made, and stopped.`,
    'machines.delete': (on) => `${on} is deleted.`,
    'machines.start': (on) => `${on} is running.`,
    'machines.stop': (on) => `${on} is stopped.`,
    'setup.own': (_on, app) => `Set up: ${app} runs machines of its own in this account.`,
};

// value: what a call was made on, as the window says it: its target, or the name typed for a call made on nothing
// value: named; nothing else.
function madeOn(call: Call): string | undefined {
    if (call.target !== undefined) {
        return call.target;
    }
    return call.confirmed.kind === 'name' ? call.confirmed.name : undefined;
}

/** What the window says of a call the engine did, in its words, in the name of the `app` it is drawn in. */
export function done(call: Call, app: string = product): string {
    const on = madeOn(call);
    const said = DONE[call.call];
    if (said !== undefined) {
        return said(on ?? '', app);
    }
    return on === undefined ? 'Done.' : `Done on ${on}.`;
}

// value: the call the Guide's name step saves the name of this Mac by.
export const NAMING = 'setup.init';

// value: what the window says once the engine kept the name of this Mac, and when its answer holds none (QA-FINAL's R9).
export function named(name: string, app: string): string {
    return `This Mac is named ${name} in ${app}.`;
}
export const UNSAVED = 'The name was not saved: the engine answered without the name it keeps.';

/** What the window says of a call no engine answered, in its words, with what the process said. */
export function unmade(call: Call, said: string): string {
    const on = madeOn(call);
    const where = on === undefined ? '' : ` on ${on}`;
    return `Nothing was done${where}: the engine did not answer (${said}).`;
}
