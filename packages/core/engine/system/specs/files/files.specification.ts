import { guest, guestMarker } from '@spwn/test/bin';
import { defineSeed } from '@spwn/test/double';
import type { Seed } from '@spwn/test/double';
import { specification } from '@spwn/test/specification';
import { macos, ubuntu } from '@spwn/test/systems';

import { account } from '../../internal/infrastructure/local/__tests__/support/accounts.ts';

// value: whether this host is a marked throwaway guest, where the real kernel's folders may be the host's.
export const marked = guest(guestMarker);

function accountOn(name: 'darwin' | 'linux'): Seed {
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

const { cleanup, integration } = specification.integration({
    services: {
        darwin: macos.compose({ ground: [accountOn('darwin')] }),
        linux: ubuntu.compose({ ground: [accountOn('linux')] }),
    },
});

export { integration };

afterAll(cleanup);
