import type { Machine } from '../../extension/machine.ts';

function absent(): never {
    throw new Error('the call is read for its declaration alone: no machine is open');
}

// invariant: reading declarations opens no machine. Any attempt to use this handle fails.
export const nowhere: Machine = {
    address: absent,
    configuration: absent,
    engine: absent,
    facts: absent,
    entries: absent,
    guest: absent,
    history: absent,
    home: absent,
    installed: absent,
    installedEach: absent,
    mark: absent,
    name: absent,
    now: absent,
    read: absent,
    readEach: absent,
    remember: absent,
    remove: absent,
    root: absent,
    run: absent,
    runGiven: absent,
    turn: absent,
    fileNaming: absent,
    turnedHere: absent,
    upheld: absent,
    turnedOn: absent,
};
