import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';

const tool = '@fleet/tool';
const manifest = "kind: plugin\nsummary: 'By uv.'\napp:\n    install:\n        uv: tool\n";

afterEach(settled);

describe('unheard', () => {
    test('an index that does not answer in time is said so, never that it holds no such tool', async () => {
        // Given - an Ubuntu that holds uv, and an index curl gives up on
        const dev = inWorld('linux', { beside: new Map([[tool, manifest]]), store: false });
        dev.held.add('uv');
        const run = dev.run.bind(dev);
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                wordsOf(args)[0] === 'curl' ? { exit: 28, output: '' } : await run(...args),
        });

        // Then - the plan is refused by the address and the limit
        const [exit, , refused] = await planOf(dev, tool);
        expect(exit).not.toBe(0);
        expect(refused).toBe(
            'plugins.step-failed: @fleet/tool: https://pypi.org/pypi/tool/json did not answer whole within 60 seconds',
        );
    });
});
