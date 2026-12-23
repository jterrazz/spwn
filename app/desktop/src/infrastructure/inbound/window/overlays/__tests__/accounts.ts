// value: the computers whose owner signed in to Claude in their terminal.
export const signedIn = new Set<string>();

// value: the computers whose engine cannot read that account.
export const unread = new Set<string>();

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
    return { machine, rows, verdict: { says, differ, unread: lost } };
}
