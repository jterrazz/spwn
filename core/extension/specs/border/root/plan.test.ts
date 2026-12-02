import { example } from '@spwn/extensions/example';

import { newMachine, scoped } from '../../../../engine/specs/extensiontest/__setup__/suite.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { runAsRoot, writes } from '../../../index.ts';
import type { Extension } from '../../../index.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const warming: Extension = {
    ...example(),
    admin: [
        {
            does: [writes('warm up', ['up']).asRoot(), writes('warm more', ['more']).asRoot()],
            name: 'warm',
            undo: [writes('cool down', ['down']).asRoot()],
        },
    ],
    grants: [runAsRoot],
};

describe('plan', () => {
    test('(c) root runs only a plan declared in admin, asked once, and its undo runs on a failed step', async () => {
        // Given - the specimen granted root with one plan, on a machine whose every command as root fails
        const machine = newMachine('dev', warming).admitting(1);
        const handle = scoped(warming, machine);

        // When - a plan it does not declare is asked, then its own plan is asked, run and ended
        const undeclared = await said(handle.root(background(), 'cool'));
        const rooted = await handle.root(background(), 'warm');
        const ran = await said(rooted.run(background()));
        await said(rooted.end(background()));

        // Then - the undeclared plan asks nothing; the plan is asked once, stops at its failed step, and is taken back
        expect(undeclared).toBe('extension.not-granted: example: the admin plan cool');
        expect(ran).toBe('`up` answered exit 1');
        expect(machine.ran).toStrictEqual([
            'asked: up',
            'asked: more',
            'asked: down',
            'root: up',
            'root: down',
            'ended',
        ]);
    });
});
