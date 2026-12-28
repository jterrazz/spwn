import { thisMac } from '../../../../../extension/machine.ts';
import { checks, fleet, listed, router, states, stopped } from '../../../__tests__/findings/mac.ts';
import type { Needs } from '../../../contract/findings.ts';

function raisedBy(needs: Needs): string {
    return needs.needs
        .filter((one) => one.check === 'permissions')
        .map((one) => {
            const fix =
                one.fix === undefined
                    ? ''
                    : ` fix ${one.fix.call} ${one.fix.arguments.permission ?? ''}`;
            return `${one.tone} ${one.machine} ${one.check} "${one.says}"${fix}${one.unread ? ' unread' : ''}`;
        })
        .join('\n');
}

const cases = [
    {
        local: 'missing',
        login: 'missing',
        want: 'bad This Mac permissions "Local Network is refused to Spwn, which needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network',
    },
    {
        local: 'not-asked',
        login: 'granted',
        want: 'warn This Mac permissions "Local Network was never asked of this Mac, and Spwn needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network',
    },
    { local: 'granted', login: 'missing', want: '' },
    { local: 'not-read', login: 'not-asked', want: '' },
    { local: '', login: '', want: '' },
    {
        fails: stopped.of('the window'),
        local: 'granted',
        login: 'granted',
        want: 'warn This Mac permissions "this check could not be read: the call failed in a way its declaration does not list" unread',
    },
];

describe('permissions', () => {
    test('testAPermissionRaisesANeedOnlyFromWhatItWasReadToBe', async () => {
        // Given - this Mac's permissions in every state, and a list that cannot be read
        const asked: string[] = [];

        // When - what needs the owner is listed for each
        const raised: string[] = [];
        const ranked: (readonly [string | undefined, number | undefined])[] = [];
        for (const one of cases) {
            const peers = router({ asked, fails: one.fails, listed: states(one.local, one.login) });
            const needs = await listed({
                checks: checks(),
                machines: fleet(thisMac, 'dev'),
                peers,
            });
            raised.push(raisedBy(needs));
            if (one.local === 'missing') {
                ranked.push([needs.needs[0]?.check, needs.counts[0]?.needs]);
            }
        }

        // Then - a need is raised from what was read alone, the refused one ranks first, and listing asked nothing
        expect({ asked, ranked, raised }).toStrictEqual({
            asked: [],
            ranked: [['permissions', 2]],
            raised: cases.map((one) => one.want),
        });
    });
});
