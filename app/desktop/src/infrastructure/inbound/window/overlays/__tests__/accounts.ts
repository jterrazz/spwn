// value: the computers whose owner signed in to Claude in their terminal.
export const signedIn = new Set<string>();

// value: the computers whose engine cannot read that account.
export const unread = new Set<string>();

// value: the computers with another check that is not in order.
export const faulty = new Set<string>();

// value: the computers whose checks end only once `ended` is told so, with what they read when they began.
export const slow = new Set<string>();
export const ended: (() => void)[] = [];

type Tell = (data: { readonly answer: unknown }) => void;

export function atEnd(call: string, machine: string, tell: Tell, answer: unknown): void {
    if (call === 'checks.run' && slow.has(machine)) {
        ended.push(() => {
            tell({ answer });
        });
    } else {
        tell({ answer });
    }
}

const full = {
    kind: 'check',
    item: 'disk-used',
    state: 'needs a look',
    have: '91',
    want: 'under-80',
    fix: '',
};

const claude = {
    kind: 'check',
    item: 'claude-auth',
    state: 'needs a look',
    have: 'signed-out',
    want: 'signed-in',
    fix: 'In the machine run `claude auth login`.',
};

// value: the checks of a computer whose account is signed out, signed in, or cannot be read. `here` is an engine that
// value: opens the sign-in itself.
export function accounted(fault: string, machine: string) {
    const { have, fix, ...bare } = claude;
    const signin = fault === 'sign-in here' ? { signin: 'claude' } : {};
    const [says, differ, lost, row] = unread.has(machine)
        ? ['1 not read', 0, 1, { ...bare, state: 'unknown', why: 'it did not say it' }]
        : signedIn.has(machine)
          ? ['In order', 0, 0, { ...bare, have: 'signed-in', state: 'as expected' }]
          : ['1 differs', 1, 0, { ...bare, have, fix, ...signin }];
    const rows = [{ kind: 'item', item: 'ruff', state: 'present' }, row];
    return faulty.has(machine)
        ? {
              machine,
              rows: [...rows, full],
              verdict: { says: `${String(differ + 1)} differ`, differ: differ + 1, unread: lost },
          }
        : { machine, rows, verdict: { says, differ, unread: lost } };
}
