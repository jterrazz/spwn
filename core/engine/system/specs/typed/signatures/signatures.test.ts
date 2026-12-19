import { codesign } from '../../../composition.ts';
import { unsigned } from '../../../contract/errors.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import { context } from '../../__setup__/plan.ts';
import { code, Recorded, thrown, words } from '../../__setup__/runner.adapter.ts';

const at = '/usr/bin/codesign';

// value: codesign over the code at each path: signed by a team, signed with no team when the team is empty, and not
// signed when the path is not there. `--verify --strict` says nothing and ends 0 on signed code, and ends 1 with the
// sentence of codesign on code not signed; `--display --verbose=2` writes its lines on the stream of errors,
// `TeamIdentifier=not set` when no team signed it.
function signed(teams: Readonly<Record<string, string>>): (command: Command) => Ran {
    return (command) => {
        const args = command.args ?? [];
        const path = args.at(-1) ?? '';
        const team = teams[path];
        const asked = args.slice(0, -1).join(' ');
        if (team === undefined) {
            return { errors: `${path}: code object is not signed at all\n`, exit: 1, output: '' };
        }
        if (asked === '--verify --strict') {
            return { errors: '', exit: 0, output: '' };
        }
        if (asked === '--display --verbose=2') {
            return {
                errors: `Executable=${path}/Contents/MacOS/Spwn Next\nIdentifier=com.jterrazz.spwn.next\nFormat=app bundle with Mach-O thin (arm64)\nAuthority=Developer ID Application\nTeamIdentifier=${team === '' ? 'not set' : team}\n`,
                exit: 0,
                output: '',
            };
        }
        return { errors: 'codesign: unrecognized option\n', exit: 2, output: '' };
    };
}

describe('signatures', () => {
    test('testSignedCodeAnswersItsTeam', async () => {
        // Given - code signed by a team
        const runner = new Recorded({
            [at]: signed({ '/Applications/Spwn Next.app': 'ABCDE12345' }),
        });

        // When - its team is read
        const team = await codesign(runner).team(context, '/Applications/Spwn Next.app');

        // Then - it is the team, read by a strict verification then the display, at one path, with no environment
        expect(team).toBe('ABCDE12345');
        expect(words(runner.asked())).toStrictEqual([
            [at, '--verify', '--strict', '/Applications/Spwn Next.app'],
            [at, '--display', '--verbose=2', '/Applications/Spwn Next.app'],
        ]);
        expect(runner.asked().map((asked) => asked.env)).toStrictEqual([[], []]);
    });

    test('testCodeWithNoTeamIsUnsigned', async () => {
        // Given - code not signed, code signed with no team, and paths that are not from the root and clean
        const runner = new Recorded({ [at]: signed({ '/Applications/Adhoc.app': '' }) });
        const signatures = codesign(runner);
        const teamOf = async (path: string): Promise<string> =>
            await signatures.team(context, path);

        // When - the team of each is read
        const none = await Promise.all(
            ['/Applications/Plain.app', '/Applications/Adhoc.app'].map(
                async (path) => await code(async () => await teamOf(path)),
            ),
        );
        const ran = runner.asked().length;
        const refused = await Promise.all(
            ['Spwn Next.app', '-v', '/Applications/../Spwn Next.app', '', '/Applications/'].map(
                async (path) => await thrown(async () => await teamOf(path)),
            ),
        );

        // Then - each is unsigned, and a path refused ran nothing
        expect(none).toStrictEqual([unsigned.code, unsigned.code]);
        expect(
            refused.map(
                (error) =>
                    error instanceof Error &&
                    error.message.startsWith(unsigned.code) &&
                    error.message.includes('not an absolute and clean path'),
            ),
        ).toStrictEqual([true, true, true, true, true]);
        expect(runner.asked()).toHaveLength(ran);
    });
});
