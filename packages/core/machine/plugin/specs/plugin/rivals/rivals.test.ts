import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { planned } from '../../../contract/documents.ts';

const giving = (name: string, commands: string): string =>
    `kind: plugin\nsummary: 'A tool.'\nprovides: ${commands}\napp:\n    install:\n        apt: ${name}\n`;

const says =
    '@fleet/ours and @fleet/theirs each give the command rg: a terminal runs the one it finds first. Keep one of them, or check with `command -v rg`';

function linux() {
    const beside = new Map([
        ['@fleet/other', giving('other', '[other]')],
        ['@fleet/ours', giving('ours', '[rg, ours]')],
        ['@fleet/theirs', giving('theirs', '[rg]')],
    ]);
    return inWorld('linux', { beside, store: true });
}

async function noticesOf(dev: ReturnType<typeof linux>, ...names: readonly string[]) {
    const [exit, answer] = await planOf(dev, ...names);
    expect(exit).toBe(0);
    return (strict(answer, planned).notices ?? []).filter((one) =>
        one.includes('give the command'),
    );
}

describe('rivals', () => {
    afterEach(settled);

    // invariant: a plan that brings a command two plugins give names both, whether they come together or one is there.
    test('two plugins that give one command are both named by the plan', async () => {
        // Given - a Linux with neither
        const dev = linux();

        // When - both are planned with a third
        const notices = await noticesOf(dev, '@fleet/ours', '@fleet/theirs', '@fleet/other');

        // Then - the plan says it once, with the command
        expect(notices).toStrictEqual([says]);
    });

    test('a plugin that gives the command of an installed one names it too', async () => {
        // Given - one of them installed
        const dev = linux();
        await dev.command(...installing('@fleet/theirs'));

        // When - the other is planned, then each again once both are there
        const notices = await noticesOf(dev, '@fleet/ours');
        await dev.command(...installing('@fleet/ours'));
        const after = await noticesOf(dev, '@fleet/ours');

        // Then - the first plan names both, and one with nothing to do says nothing
        expect([notices, after]).toStrictEqual([[says], []]);
    });

    test('a plan whose plugins share no command says nothing of it', async () => {
        // Given - a Linux where one of the two is installed
        const dev = linux();
        await dev.command(...installing('@fleet/ours'));

        // When - a third is planned
        const notices = await noticesOf(dev, '@fleet/other');

        // Then - nothing is said
        expect(notices).toStrictEqual([]);
    });
});
