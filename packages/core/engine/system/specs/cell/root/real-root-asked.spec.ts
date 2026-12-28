import { background } from '../../../../../kernel/confirmation/context.ts';
import { Owner } from '../../../__tests__/environment/root/owner.ts';
import { admin, command, planOf } from '../../../__tests__/environment/root/plan.ts';
import { code } from '../../../__tests__/environment/runner.adapter.ts';
import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { rootRefused } from '../../../contract/errors.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';
import { integration } from '../root.specification.ts';

describe('real root asked', () => {
    test('a plan of two admin steps, on a host whose sudo asks a password, asks the owner once and runs each as root', async () => {
        // Given - the child of a plan run as an account whose sudo asks its password, and a plan of two steps
        const context = background();
        const steps = [
            admin('say who runs it', '/usr/bin/id', '-u'),
            admin('say its group', '/usr/bin/id', '-g'),
        ];

        // When - the plan is authorized, each step runs, another command is tried, and it ends
        const result = await integration.call(async ({ cell }) => {
            const kernel = realKernel(ending);
            const owner = new Owner(cell);
            const plan = owner.as(planOf(owner));
            const authorized = await createRoot(kernel)
                .hostOf(startOf(kernel, plan), owner.askpass)
                .authorize(context, steps);
            const first = await authorized.run(context, command('/usr/bin/id', '-u'));
            const second = await authorized.run(context, command('/usr/bin/id', '-g'));
            const other = await code(
                async () => await authorized.run(context, command('/usr/bin/id', '-n')),
            );
            await authorized.end(context);
            return [owner.asks(), first.output, first.exit, second.output, second.exit, other];
        });

        // Then - the owner was asked once, both steps ran as root, and the other was refused
        expect(result.value).toStrictEqual([1, '0\n', 0, '0\n', 0, rootRefused.code]);
    }, 30_000);
});
