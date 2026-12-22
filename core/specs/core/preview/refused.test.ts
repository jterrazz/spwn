import { settled } from '@spwn/test/double';

import { previewUnread } from '../../../machine/machine/contract/modes.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview, tried } from './__setup__/pressing.ts';

afterEach(settled);

describe('refused', () => {
    afterEach(released);

    // invariant: a create that names a preview is made only while that preview is what this engine showed of the file as
    // it stands: nothing is made of any other, and the words say to read it again.
    test('a preview this engine never showed, or whose sources changed since, makes no machine', async () => {
        // Given - a preview, then a plugin of the file edited
        const { on, shelf } = await pressing();
        const { digest } = await preview(on);
        const unknown = await tried(on, '--preview', 'a'.repeat(64), '--press', 'one');
        const plugin = shelf.plugin.get('tool') ?? '';
        shelf.plugin.set('tool', `${plugin}# a word\n`);
        const edited = await tried(on, '--preview', digest, '--press', 'one');
        shelf.plugin.set('tool', plugin);

        // Then - nothing was made by either, and the word neither spent makes the machine once the bytes are back
        const stands = await tried(on, '--preview', digest, '--press', 'one');
        expect([unknown, edited, stands]).toStrictEqual([
            [2, 'machine.preview-unread', false],
            [2, 'machine.preview-unread', false],
            [0, '', true],
        ]);
    });

    // invariant: the check reads the preview again and shows nothing: the digest of the edited file, which no person
    // read, ties nothing.
    test('the digest of a file nobody read again is none that was shown', async () => {
        // Given - the digest a file has once edited, learned from another engine
        const { on, shelf } = await pressing();
        const other = await pressing();
        const { digest } = await preview(on);
        const plugin = `${shelf.plugin.get('tool') ?? ''}# a word\n`;
        shelf.plugin.set('tool', plugin);
        other.shelf.plugin.set('tool', plugin);
        const { digest: unread } = await preview(other.on);

        // When - a create is refused for the edit, then given that digest
        const refused = await tried(on, '--preview', digest, '--press', 'one');
        const guessed = await tried(on, '--preview', unread, '--press', 'two');

        // Then - both are refused, and nothing is made
        expect([digest === unread, refused, guessed]).toStrictEqual([
            false,
            [2, 'machine.preview-unread', false],
            [2, 'machine.preview-unread', false],
        ]);
    });

    // invariant: an engine keeps the last 32 previews it showed, and its refusal says that number.
    test('a preview is forgotten once 32 others were shown, and the refusal says so', async () => {
        // Given - a preview, then 31 others
        const { on } = await pressing();
        const { digest } = await preview(on);
        const other = async (release: number) =>
            await on.run('machinefile', 'preview', file, '--release', String(release));
        for (let release = 1; release <= 31; release += 1) {
            await other(release);
        }
        await create(on, digest, { name: 'lab', press: 'one' });

        // When - one more is shown
        await other(32);
        const late = await tried(on, '--preview', digest, '--press', 'two');

        // Then - it is kept until then, and its refusal names the limit
        expect(late).toStrictEqual([2, 'machine.preview-unread', false]);
        expect(previewUnread.when).toContain('32 others');
    });

    // invariant: one word ties one machine, never two.
    test('a create with a preview and no word, or a word already given, makes no machine', async () => {
        // Given - a preview, and lab made with a word
        const { on } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest, { name: 'lab', press: 'one' });

        // Then - dev is made by neither, and lab is still covered for its word
        const bare = await tried(on, '--preview', digest);
        const again = await tried(on, '--preview', digest, '--press', 'one');
        const lab = await covered(on, digest, 'lab', 'one');
        expect([bare, again, lab.covered]).toStrictEqual([
            [2, 'machine.press-needed', false],
            [2, 'machine.press-needed', false],
            true,
        ]);
    });
});
