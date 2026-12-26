import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { following, soon, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { operationsIn } from '../__setup__/pulled.ts';
import { machine } from './__setup__/machine.ts';
import { signing } from './__setup__/signing.ts';

afterAll(async () => {
    await unmade();
});

// value: a guest whose `gh` shows its code, then waits for a person who never comes.
const gh = `case "$1 $2" in
'auth status') echo 'You are not logged into any GitHub hosts. To log in, run: gh auth login' >&2; exit 1 ;;
'auth login') echo 'one-time code: ABCD-1234'; echo 'https://github.com/login/device'; : > "$(dirname "$0")/shown"; while :; do sleep 0.1; done ;;
'api user') exit 4 ;;
esac
`;

describe('left', () => {
    // invariant: the code of a sign-in is shown where it was asked, so it ends with the person there.
    test('a sign-in ends on its machine when the terminal that asked for it is interrupted', async () => {
        // Given - a sign-in asked at a terminal, whose program showed its code and waits
        const { left, place } = await machine(signing(gh));
        const terminal = following(place.home, ['accounts', 'sign-in', 'gh', '--on', 'dev'], {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const signin = async (): Promise<string> => {
            const listed = operationsIn(await call(place, '{"call":"operations.list","input":{}}'));
            return listed.find((one) => one.startsWith('accounts.sign-in ')) ?? '';
        };
        const shown = await soon(() => existsSync(join(place.machines, 'programs', 'shown')));
        const waiting = await signin();

        // When - the person there interrupts it
        await terminal.interrupt();
        await soon(async () => (await signin()) !== waiting);

        // Then - it was cancelled, never left to run
        expect([shown, waiting, await signin()]).toStrictEqual([
            true,
            'accounts.sign-in running',
            'accounts.sign-in cancelled',
        ]);
        await left();
    }, 60_000);
});
