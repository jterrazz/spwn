import { settled } from '@spwn/test/double';

import { digestOf, seeing } from '../../../__tests__/plugin/asked.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';

const editor =
    "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        mas: '424389933'\n";

// value: a Mac that holds mas, and two plugins that name one app, the second requiring the first.
function mac(): ReturnType<typeof inWorld> {
    const beside = new Map([
        ['@fleet/fcp', editor],
        ['@fleet/again', editor.replace('app:', "requires:\n    - '@fleet/fcp'\napp:")],
    ]);
    const made = inWorld('macos', { beside, store: true });
    made.held.add('mas');
    return made;
}

async function installed(dev: ReturnType<typeof mac>, plugin: string): Promise<number> {
    const plan = await planOf(dev, plugin);
    const [exit] = await dev.command(...seeing(digestOf(plan), plugin));
    return exit;
}

function apps(dev: ReturnType<typeof mac>): readonly string[] {
    return [...dev.held].filter((one) => one.startsWith('mas-app:'));
}

describe('again', () => {
    afterEach(settled);

    // invariant: signing in is the whole repair: the same plugin, planned again, installs once, and then has nothing to do.
    test('an install refused signed out succeeds when planned again signed in, once', async () => {
        // Given - a Mac signed out, whose install was refused
        const dev = mac();
        const refused = await installed(dev, '@fleet/fcp');

        // When - an account signs in, and it is installed, then planned again
        dev.held.add('mas-account');
        const exit = await installed(dev, '@fleet/fcp');
        const [again, plan] = await planOf(dev, '@fleet/fcp');

        // Then - the retry installed it, and nothing is left to plan
        expect([refused === 0, exit, again]).toStrictEqual([false, 0, 0]);
        expect(plan).not.toContain('"does"');
        expect(apps(dev)).toStrictEqual(['mas-app:424389933@11.1']);
    });

    test('one id named by two plugins of a plan installs one app, and neither plans it again', async () => {
        // Given - a Mac signed in, and a plugin that names the app of the one it requires
        const dev = mac();
        dev.held.add('mas-account');

        // When - it is installed, then planned again
        const exit = await installed(dev, '@fleet/again');
        const [again, plan] = await planOf(dev, '@fleet/again');

        // Then - the app is there once, and nothing is left to plan
        expect([exit, again]).toStrictEqual([0, 0]);
        expect(plan).not.toContain('"does"');
        expect(apps(dev)).toStrictEqual(['mas-app:424389933@11.1']);
    });
});
