import { ask, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { over } from '../../../composition.ts';
import { list } from '../../../contract/machines.ts';

const context = background();

describe('system', () => {
    test('the list says linux or macos for a machine whose system is known, and nothing for another', async () => {
        // Given - a Linux machine, a macOS one, one never read and one still being made
        const { calls } = over(
            new Host(
                { id: 'dev', name: 'dev', state: 'running', system: 'linux' },
                { id: 'studio', name: 'studio', state: 'stopped', system: 'macos' },
                { id: 'older', name: 'older', state: 'stopped' },
                { id: 'making', name: 'making', state: 'stopped', system: 'unread' },
            ),
            [],
        );

        const router = new Router();
        router.list(...calls);

        // When - they are listed
        const { machines } = await ask(context, router, list, {});

        // Then - each says its own, and the last two leave the key out
        expect(machines.map((one) => [one.id, one.system, 'system' in one])).toStrictEqual([
            ['dev', 'linux', true],
            ['making', undefined, false],
            ['older', undefined, false],
            ['studio', 'macos', true],
        ]);
    });
});
