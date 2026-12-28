import { thisMac } from '../../../../../extension/machine.ts';
import { planning } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    checks,
    code,
    fleet,
    handlerOf,
    id,
    invoke,
    listed,
    need,
    reporter,
    reporting,
    router,
    states,
    unlisted,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

const context = background();

const absent = [
    ['needs.show', 'ffffffff'],
    ['needs.fix', 'ffffffff'],
] as const;

describe('outcomes', () => {
    test('testEveryDeclaredOutcomeOfShowAndFix', async () => {
        // Given - this Mac's need, one fixed by hand, and one another Mac reported
        const asked: string[] = [];
        const peers = router({ asked, listed: states('missing', 'granted') });
        const given: Given = {
            checks: checks(),
            machines: fleet(thisMac),
            peers,
            reporters: reporting(reporter('Mac mini', need({ says: 'full' }))),
        };
        const { needs } = await listed(given);
        const [own = need({}), byHand = need({}), far = need({})] = needs;

        // When - each is shown, planned, and fixed, and an id nothing holds, and with no machine listed
        const [shown, showError] = await invoke(given, 'needs.show', id(byHand));
        const plan = await handlerOf(compose(given).calls, 'needs.fix').invoke(
            planning(context),
            id(own),
        );
        const planAsked = asked.length;
        const refusals = [];
        for (const [name, of] of [
            ...absent,
            ['needs.fix', byHand.id],
            ['needs.fix', far.id],
        ] as const) {
            const [, error] = await invoke(given, name, `{"id":"${of}"}`);
            refusals.push(code(error));
        }
        const broken: Given = { machines: unlisted };
        const unread = [];
        for (const name of ['needs.show', 'needs.fix']) {
            const [, error] = await invoke(broken, name, id(own));
            unread.push(code(error));
        }

        // Then - a need is shown, its plan said before it, and each refusal by its code, with nothing run
        expect(showError).toBeUndefined();
        expect(shown).toContain('"says":"This Mac is full","repair":"free some space"');
        expect({ asked, plan: [marshal(plan), planAsked], refusals, unread }).toStrictEqual({
            asked: [],
            plan: [
                '{"steps":["ask this Mac for Local Network: open the place of System Settings where it is given"],"writes":[]}',
                0,
            ],
            refusals: ['findings.no-need', 'findings.no-need', 'findings.by-hand', 'findings.far'],
            unread: ['findings.fleet-unread', 'findings.fleet-unread'],
        });
    });
});
