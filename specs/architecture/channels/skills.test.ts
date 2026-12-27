import { filesOf } from '../../__setup__/files.ts';
import { unbaked } from '../__setup__/channels.ts';

// invariant: the channel scan reads the pages an agent reads to use a brick, `<brick>/skill/SKILL.md`, which a
// generator writes with the program of the sources' channel: a page names no other channel, and its commands run that
// program.
describe('skills', () => {
    test.each([
        [
            "a skill page that names another channel than the sources'",
            {
                'packages/core/x/x/skill/SKILL.md':
                    '# x\n\nRepair: remove the items under sh.spwn.app.\n',
            },
            ['packages/core/x/x/skill/SKILL.md: names a channel'],
        ],
        [
            "a skill page whose commands are not the program of the sources' channel",
            {
                'packages/extensions/machines/x/skill/SKILL.md':
                    '# x\n\n```sh\nspwn x show\n```\n\nUsage: `spwn x show [--json]`\n',
            },
            [
                'packages/extensions/machines/x/skill/SKILL.md:4: runs `spwn`',
                'packages/extensions/machines/x/skill/SKILL.md:7: runs `spwn`',
            ],
        ],
    ] as const)('the scan bites: %s', (_case, given, says) => {
        // Given - a tree holding that page
        const said = unbaked(filesOf(given));

        // Then - each refusal opens as the case says
        expect(said.map((one, at) => one.startsWith(says[at] ?? '\u0000'))).toStrictEqual(
            says.map(() => true),
        );
        expect(said).toHaveLength(says.length);
    });

    test("the scan leaves alone a skill page of the sources' channel, written as its generator writes it", () => {
        // Given - a page that runs the sources' program and says the sources' app
        const said = unbaked(
            filesOf({
                'packages/core/x/x/skill/SKILL.md':
                    '# x\n\n```sh\nspwn-next x show\n```\n\nUsage: `spwn-next x show`\n\nRepair: once Spwn Next has replaced it.\n',
            }),
        );

        // Then - nothing is refused
        expect(said).toStrictEqual([]);
    });
});
