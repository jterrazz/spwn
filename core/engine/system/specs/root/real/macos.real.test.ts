import { real } from '@spwn/test/cell';
import { join } from 'node:path';

import { Owner } from './__setup__/owner.ts';
import { holding, interrupted, ran, terminated } from './__setup__/plan.ts';

real.describe('real root on macOS', { on: ['macos'] }, (box) => {
    test('a step that runs a command in the user domain by launchctl asuser is ended with its plan', async () => {
        // Given - a step that runs a long command as the plan's account in its launchd domain
        const owner = new Owner(box);
        const marker = join(owner.folder, 'asuser-marker');
        const word = 'sleep 62.3';
        const uid = String(process.getuid?.() ?? 0);
        const step = ['/bin/launchctl', 'asuser', uid, '/bin/sleep', '62.3'];
        const held = await holding(owner, [step]);
        await ran(held, step);

        // When - the plan is terminated one second into the step
        const left = await terminated(held, marker, word);

        // Then - nothing that names the step is left, what launchctl started included
        expect(left).toStrictEqual(interrupted);
    }, 30_000);

    test('a step whose launchctl asuser starts a grandchild that ignores SIGTERM is ended with its plan, the grandchild included', async () => {
        // Given - a step that runs, in the user's launchd domain, a shell that ignores SIGTERM
        const owner = new Owner(box);
        const marker = join(owner.folder, 'asuser-stubborn-marker');
        const word = 'sleep 62.9';
        const uid = String(process.getuid?.() ?? 0);
        const step = [
            '/bin/launchctl',
            'asuser',
            uid,
            '/bin/sh',
            '-c',
            `trap '' TERM; /bin/${word}`,
        ];
        const held = await holding(owner, [step]);
        await ran(held, step);

        // When - the plan is terminated one second into the step
        const left = await terminated(held, marker, word);

        // Then - nothing that names the step is left: launchctl's grandchild did not outlive it
        expect(left).toStrictEqual(interrupted);
    }, 30_000);
});
