// value: an installation of the whole file on the guest, as the engine tells it to a window that opens.
const whole = {
    call: 'machinefile.apply',
    cancellable: false,
    ended: 5,
    id: 'whole',
    label: 'Installing on Previous',
    part: 'whole',
    started: 4,
    steps: [],
    target: { kind: 'host', name: 'lab-2' },
};

const CUT = new Set(['cut', 'unfinished']);

// value: the installation each case remembers: one cut before its end, one that ended well by whoever asked it, or none.
function ended(fault: string): readonly object[] {
    if (CUT.has(fault)) {
        return [{ ...whole, by: 'window', state: 'interrupted' }];
    }
    return fault.startsWith('by ') ? [{ ...whole, by: fault.slice(3), state: 'done' }] : [];
}

// value: every operation the engine tells of the guest: its installation, then its creation once made.
export function toldOf(fault: string, op: undefined | { readonly id: string }): readonly object[] {
    const made = op === undefined ? [] : [{ ...op, id: fault === 'replaced' ? 'again' : op.id }];
    return [...ended(fault), ...made];
}
