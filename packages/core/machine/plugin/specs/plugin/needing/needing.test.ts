import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { digest, Shelf } from '../../../__tests__/plugin/bench.ts';
import { inWorld, readers } from '../../../__tests__/plugin/store.ts';
import { composed } from '../../../composition.ts';

const context = background();

function recorded(plugin: string): string {
    return JSON.stringify({
        added: ['~/.it'],
        kind: 'install',
        machine: 'dev',
        names: ['~/.it'],
        plugin,
        source: digest,
        way: 'script',
    });
}

async function needingOn(installed: readonly string[], plugin: string) {
    const shelf = new Shelf();
    for (const one of installed) {
        shelf.lay(`${one} on dev`, recorded(one));
    }
    const { needing } = composed({ ...readers(), shelf });
    const names = await needing(context, inWorld('linux'), plugin);
    return names.toSorted();
}

describe('needing', () => {
    afterEach(settled);

    // invariant: what needs a plugin is read from what is installed, through every plugin between them.
    test('a role with a browser names each installed plugin that needs its sandbox, and no other', async () => {
        // Given - the plugins of a role that drives a browser, and one that needs no sandbox
        const role = [
            '@spwn/browser-sandbox',
            '@spwn/browser-shell',
            '@spwn/job-agent-browser',
            '@spwn/uv',
            '@spwn/video-sample',
        ];

        // Then - the four are named, and a machine with the shell alone names two
        const names = await needingOn(role, '@spwn/browser-sandbox');
        expect(names).toStrictEqual(role.filter((one) => one !== '@spwn/uv'));
        const names2 = await needingOn(role.slice(0, 2), '@spwn/browser-sandbox');
        expect(names2).toStrictEqual(role.slice(0, 2));
        const names3 = await needingOn([], '@spwn/browser-sandbox');
        expect(names3).toStrictEqual([]);
    });
});
