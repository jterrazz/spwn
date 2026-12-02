import { defineSeed } from '@spwn/test/double';
import type { Seed } from '@spwn/test/double';

// value: the one account a policy test of the system brick runs as on an emulated machine, and its home on each system.
export const account = { gid: 20, name: 'neo', uid: 501 };

// value: the seed that lays the account of a policy test on the home of a system, which a specification composes its
// machine with.
export function accountOn(name: 'darwin' | 'linux'): Seed {
    const home = name === 'darwin' ? '/Users/neo' : '/home/neo';
    return defineSeed({
        states: {
            accounts: {
                home,
                uid: account.uid,
                users: [{ home, name: account.name, shell: '/bin/sh', uid: account.uid }],
            },
        },
    });
}
