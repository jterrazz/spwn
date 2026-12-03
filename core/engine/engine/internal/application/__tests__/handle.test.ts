import { runAsRoot } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { RootPort } from '../../../../system/contract/root.ts';
import { handle, noFleet } from '../handle.ts';
import { openSwitches, Switches } from '../switches.ts';

// value: a part that declares one plan, `raise`, under the grant to run as root.
const lifting: Extension = {
    admin: [{ does: [writes('raise it', ['pmset', '-a', '1']).asRoot()], name: 'raise' }],
    grants: [runAsRoot],
    name: 'lifter',
    summary: 'A part of the proofs that declares one plan of root.',
};

// value: a port of root that counts the times it is asked to authorize, and authorizes nothing.
function counting(asked: string[]): RootPort {
    return {
        authorize: async (_context, steps) => {
            asked.push(steps.map((step) => step.does).join(', '));
            return await Promise.reject(new Error('not authorized in this proof'));
        },
    };
}

async function messageOf(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('handle', () => {
    test('the handle reaches the port of root for a plan its part declares alone: any other is refused, and the port is asked nothing', async () => {
        // Given - the handle of the part on dev, with a port of root that counts what it is asked
        const asked: string[] = [];
        const shelf = inProcess();
        const machine = handle({
            fleet: noFleet,
            machine: 'dev',
            of: lifting,
            port: async () => await Promise.resolve(counting(asked)),
            process: 0,
            switches: new Switches({
                book: () => openSwitches(shelf),
                declared: async () => await Promise.resolve(['', '', false] as const),
                locate: noFleet.locate,
                names: [],
                opted: [],
            }),
            values: new Map(),
        });

        // When - a plan it does not declare is asked, then the one it declares
        const other = await messageOf(machine.root(background(), 'other'));
        const raise = await messageOf(machine.root(background(), 'raise'));

        // Then - the plan it does not declare is root-refused before the port is asked; the one it declares reaches it
        expect([other, raise, asked]).toStrictEqual([
            'system.root-refused: dev',
            'not authorized in this proof',
            ['raise it'],
        ]);
    });
});
