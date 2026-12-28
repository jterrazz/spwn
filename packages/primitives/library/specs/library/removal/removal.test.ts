import { background } from '@spwn/core/kernel/confirmation/context';

import { Clones } from '../../../__tests__/library/clones.adapter.ts';
import { Copies } from '../../../__tests__/library/copies.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { followedOf, yoursOf } from '../../../__tests__/library/held.ts';
import { validated } from '../../../internal/application/validate.ts';

const plugin = `kind: plugin
summary: Tool.
app:
    install:
        script:
            - { from: scripts/install.sh, removed-by: scripts/remove.sh, installed-if: { command: tool } }
`;
const files = () => new Mapped({ 'plugins/tool.yaml': plugin });

const sources = () => ({
    clones: new Clones(),
    copies: new Copies(),
    followed: followedOf([], false),
    index: {},
    shipped: files(),
    yours: yoursOf(files(), new Map([['./theirs', files()]]), false),
});

async function judged(written: string): Promise<string> {
    try {
        const { checked } = await validated(sources(), background(), written);
        return `${checked} checked`;
    } catch (error) {
        return String(error);
    }
}

describe('removal', () => {
    // invariant: what takes back an install runs with its rights, so only files signed with the app may name it.
    test.each(['', 'tool', './theirs'])(
        'a file that does not ship inside Spwn may name no removal: %p',
        async (written) => {
            // Given - a plugin of another source that names a script that takes back its install
            const says = await judged(written);

            // Then - it is refused by its file and the reason
            expect(says).toContain('plugins/tool.yaml');
            expect(says).toContain('`removed-by` is kept for the plugins that ship inside Spwn');
        },
    );

    test('the same file passes in the store that ships inside Spwn', async () => {
        // Given - the same plugin in the shipped store
        const says = await judged('@spwn/tool');

        // Then - it is checked
        expect(says).toBe('1 checked');
    });
});
