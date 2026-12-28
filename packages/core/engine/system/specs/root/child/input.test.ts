import { hold, mostInput } from '../../../../../kernel/secret/value.ts';
import {
    admin,
    collected,
    context,
    guarded,
    heldOpen,
    host,
} from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { serveRoot } from '../../../composition.ts';
import { sound } from '../../../internal/application/root/steps.ts';

const run = ['fetch', '-K', '-'];
const askpass = '/opt/spwn/ask';
const planted = ['orchid', 'lantern'].join('-');

const coded = (said: string | Uint8Array): string => Buffer.from(said).toString('base64');

// value: what a child did of the lines it was handed: the words and the environment of each program it ran, what each
// was fed, what it answered, and what it failed with.
async function served(...lines: readonly string[]) {
    const { mac } = host(0, 0);
    const answered = collected();
    const told = await thrown(async () => {
        await serveRoot(
            { context, guard: guarded(), programs: mac },
            { input: heldOpen(`${lines.join('\n')}\n`, answered), output: answered.writer },
            undefined,
        );
    });
    const asked = mac.asked();
    return {
        answered: answered.said(),
        fed: asked.map(({ input }) => new TextDecoder().decode(input?.reveal())),
        ran: asked.map(({ args, env, program }) => ({ args, env, program })),
        told: String(told),
    };
}

// value: the lines of a plan of one step and of that step, each handed the input given.
function handed(input: unknown): readonly string[] {
    return [
        { askpass, steps: [{ does: 'fetch it', input, run }] },
        { input, run },
    ].map((line) => JSON.stringify(line));
}

describe('input', () => {
    test.each([
        ['an option of sudo', '--chroot=/tmp/taken\n-u other'],
        ['a program', '/bin/rm -rf /\n'],
        ['a path of a guard', '/tmp/taken/spwn-supervise'],
        ['an environment', 'SUDO_ASKPASS=/tmp/taken\nPATH=/tmp/taken'],
        ['a line of the wire', '{"run":["rm","-rf","/"]}\n'],
    ])(
        'an input that reads as %s is fed to its step and changes nothing the child runs',
        async (_, said) => {
            // Given - the child of a plan of one step, handed no input, then one that says something

            // When - each runs its step
            const without = await served(...handed(undefined));
            const given = await served(...handed(coded(said)));

            // Then - the same programs, words and environments, but the question's note that an input is given
            const words = JSON.stringify(given.ran).replace(' (its input given privately)', '');
            expect(words).toBe(JSON.stringify(without.ran));
            expect(given.fed.filter((one) => one !== '')).toStrictEqual([said]);
            expect([given.answered, given.told]).toStrictEqual([without.answered, without.told]);
        },
    );

    test('an input of another step, one past the bound and one that is no bytes run nothing, and no word says any of it', async () => {
        // Given - a plan of one step, and lines whose input is another's, too long, no base64, no text, or cut short
        const own = coded('its own');
        const [plan = '', step = ''] = handed(own);
        const past = coded(new Uint8Array(mostInput + 1).fill(65));
        const other = JSON.stringify({ input: coded(planted), run });
        const cut = step.slice(0, -1).replace(own, planted);
        const read = [[plan, other], ...[past, `${planted} `, [planted]].map(handed), [plan, cut]];

        // When - a child reads each
        const told = await Promise.all(read.map(async (lines) => await served(...lines)));

        // Then - no step ran, and neither the answer, the failure nor a program's words repeat it
        expect(told.map(({ fed }) => fed.join(''))).toStrictEqual(told.map(() => ''));
        expect(told[0]?.answered).toBe('{}\n{"refused":true}\n');
        const said = JSON.stringify(told);
        expect([planted, coded(planted), past].filter((one) => said.includes(one))).toStrictEqual(
            [],
        );
    });

    test('a plan whose input is past the bound is refused before it crosses, naming the program alone', async () => {
        // Given - a step handed an input a byte past it
        const { command, does } = admin('fetch it', ...run);
        const input = hold('', new Uint8Array(mostInput + 1));

        // When - the engine judges the plan
        const told = await thrown(async () => {
            await Promise.resolve();
            sound([{ command: { ...command, input }, does }]);
        });

        // Then - its refusal says the bound
        expect(String(told)).toContain(
            'fetch: its input is past the 262144 bytes a command is handed',
        );
    });
});
