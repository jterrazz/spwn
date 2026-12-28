import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { saidLeft } from '../../../internal/application/saying.ts';
import { mise } from '../../../internal/domain/providers/mise.ts';

describe('pins', () => {
    afterEach(settled);

    // invariant: what Spwn's file pins is the one version it asked for, never every version mise holds of that tool.
    test('a tool held at two versions is read at the one the file of Spwn pins', async () => {
        // Given - Node at the version Spwn's file pins, beside another nobody pins
        const dev = inWorld('linux', { beside: new Map(), store: true });
        for (const one of ['mise', 'mise:node@22.24.0', 'mise-other:node@20.11.0']) {
            dev.held.add(one);
        }

        // When - Spwn's read of what mise holds is asked
        const read = await dev.run(background(), ...(mise.globals?.asks ?? []));

        // Then - only the version pinned is read as one of Spwn's
        expect(mise.globals?.names(read.output)).toStrictEqual(['node@22.24.0']);
    });

    // invariant: a person who updates such a tool by hand leaves in the file the version they asked, `22`, which two versions
    // can meet: mise refuses to remove a name it holds two versions of, so the command given names each.
    test('the command that removes a tool held at two versions of its pin names both', async () => {
        // Given - a machine whose mise lists two versions that meet the pin of Spwn's file
        const nodes = ['22.1.0', '22.24.0'].map((version) => ({ installed: true, version }));
        const output = `[tools]\nnode = "22"\n%% mise ls --json\n${JSON.stringify({ node: nodes })}`;
        const dev = inWorld('linux', { beside: new Map(), store: true });
        const run = async () => await Promise.resolve({ exit: 0, output });
        Object.defineProperty(dev, 'run', { value: run });

        // When - the tool, which no record names, is said to be left
        const copy = { name: 'node@22', plugin: '@fleet/node', way: 'mise', why: 'seen' } as const;
        const said = await saidLeft(background(), dev, [copy]);

        // Then - the command that gives it to Spwn removes both, each by its own version
        expect(said.join('')).toContain(
            'run `mise uninstall node@22.1.0 node@22.24.0`, then apply',
        );
    });
});
