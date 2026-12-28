import { held } from '../../../../../kernel/failure/failure.ts';
import {
    collected,
    context,
    guarded,
    heldOpen,
    host,
    pipe,
    text,
} from '../../../__tests__/environment/plan.ts';
import { code, lines, thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { serveRoot } from '../../../composition.ts';
import { interrupted } from '../../../contract/errors.ts';
import type { Signal as Ending } from '../../../contract/kernel.ts';
import type { Runner } from '../../../contract/local.ts';

const plan =
    '{"askpass":"/opt/spwn/ask","steps":[{"does":"install git","run":["apt-get","install","git"]}]}\n';

// value: the child of a plan handed its plan, then ended by the signal given, and what it threw and ran.
async function signalled(
    signal: Ending,
): Promise<{ readonly ran: readonly string[]; readonly told: string }> {
    const { mac } = host(0, 0);
    const toChild = pipe();
    const { promise, resolve } = Promise.withResolvers<Ending>();
    const pipes = { input: toChild.reader, output: collected().writer };
    const ended = code(async () => {
        await serveRoot({ context, guard: guarded(), programs: mac }, pipes, promise);
    });
    await toChild.writer.write(new TextEncoder().encode(plan));
    resolve(signal);
    const told = await ended;
    await toChild.writer.close();
    return { ran: lines(mac.asked()), told };
}

// value: an escape as Go writes it, its backslash then its letters.
function escaped(letters: string): string {
    return ['\\', letters].join('');
}

describe('child', () => {
    test('testTheChildRunsOnlyTheStepsOfItsPlan', async () => {
        // Given - a plan of one admin step, then a command it does not name, then its step
        const { mac } = host(0, 0);
        const written = `${plan}{"run":["rm","-rf","/"]}\n{"run":["apt-get","install","git"]}\n`;
        const answered = collected();

        // When - the child reads them to their end
        await serveRoot(
            { context, guard: guarded(), programs: mac },
            { input: heldOpen(written, answered), output: answered.writer },
            undefined,
        );

        // Then - it gave the rights, refused the other command, ran its step, and gave the rights back
        expect(answered.said()).toBe('{}\n{"refused":true}\n{"output":"done"}\n');
        const ran = lines(mac.asked());
        expect([ran.length, ran[1], ran[2]]).toStrictEqual([
            3,
            '/usr/bin/sudo -n -- /opt/spwn/spwn-supervise -- /usr/bin/apt-get install git',
            '/usr/bin/sudo -k',
        ]);
    });

    test("the question shows a word that is not plain as Go's strconv.Quote writes it, and each % doubled", async () => {
        // Given - a step whose words are not plain, and what Go 1.27's strconv.Quote wrote for the first on the bench
        const { mac } = host(0, 0);
        const invisible = String.fromCodePoint(0x01, 0x7f, 0xa0);
        const spaces = String.fromCodePoint(0x85, 0x20_0b, 0x20_28);
        const word = `a"b\\c\n\t${invisible}é😀${spaces}`;
        const asked = {
            askpass: '/opt/spwn/ask',
            steps: [{ does: 'say it', run: ['printf', word, '100%'] }],
        };
        const fromGo = [
            String.raw`"a\"b\\c\n\t`,
            ...['x01', 'x7f', 'u00a0'].map((one) => escaped(one)),
            'é😀',
            ...['u0085', 'u200b', 'u2028'].map((one) => escaped(one)),
            '"',
        ].join('');
        const pipes = { input: text(`${JSON.stringify(asked)}\n`), output: collected().writer };

        // When - the child asks for the rights
        await serveRoot({ context, guard: guarded(), programs: mac }, pipes, undefined);

        // Then - the question shows the word as Go does, every `%` doubled, then the guard the step runs under
        expect(mac.asked()[0]?.args?.[2]).toBe(
            `Spwn asks the rights of an administrator for this plan alone, to run say it (printf ${fromGo} "100%%"). Each step runs under Spwn's guard /opt/spwn/spwn-supervise, which ends the processes a step started and left, at its end or when the plan is interrupted; a service handed to the system is not ended. Password: `,
        );
    });

    test('two values on one line are no line of the wire: the child answers nothing, runs nothing as root, and gives the rights back', async () => {
        // Given - the plan and a step written on one line, with no new line between them
        const { mac } = host(0, 0);
        const answered = collected();
        const written = `${plan.trim()}{"run":["apt-get","install","git"]}\n`;

        // When - the child reads them
        const told = await thrown(async () => {
            await serveRoot(
                { context, guard: guarded(), programs: mac },
                { input: text(written), output: answered.writer },
                undefined,
            );
        });

        // Then - it failed on the line, answered nothing, and only gave the rights back
        expect([told instanceof SyntaxError, answered.said(), lines(mac.asked())]).toStrictEqual([
            true,
            '',
            ['/usr/bin/sudo -k'],
        ]);
    });

    test.each([
        [
            'a step that is no sound name',
            '{"askpass":"/opt/spwn/ask","steps":[{"does":"edit the rules","run":["-e"]}]}\n',
        ],
        ['a plan of no step', '{"askpass":"/opt/spwn/ask"}\n'],
        [
            'a plan with no program to ask the owner through',
            '{"steps":[{"does":"install git","run":["apt-get","install","git"]}]}\n',
        ],
    ])(
        'the child refuses %s before it asks anything, and gives the rights back',
        async (_, written) => {
            // Given - a child handed a plan it cannot ask for
            const { mac } = host(0, 0);
            const answered = collected();

            // When - it reads the plan
            await serveRoot(
                { context, guard: guarded(), programs: mac },
                { input: text(written), output: answered.writer },
                undefined,
            );

            // Then - it refused it, asked nothing, and only gave the rights back
            expect([answered.said(), lines(mac.asked())]).toStrictEqual([
                '{"refused":true}\n',
                ['/usr/bin/sudo -k'],
            ]);
        },
    );

    test('a signal during a step ends that step, and waits for its end before the rights are given back', async () => {
        // Given - a child whose step runs until its context ends, then takes a while to end
        const said: string[] = [];
        const { promise: running, resolve: started } = Promise.withResolvers<undefined>();
        const programs: Runner = {
            run: async (asked, command) => {
                const args = command.args ?? [];
                if (args.includes('-v') || args.includes('-k')) {
                    said.push(args.includes('-v') ? 'asked' : 'given back');
                    return await Promise.resolve({ errors: '', exit: 0, output: '' });
                }
                said.push('step');
                started(undefined);
                const { promise: aborted, resolve } = Promise.withResolvers<undefined>();
                asked.signal.addEventListener('abort', () => {
                    resolve(undefined);
                });
                await aborted;
                await Bun.sleep(50);
                said.push('step ended');
                throw new Error('ended');
            },
        };
        const toChild = pipe();
        const { promise: signals, resolve: signal } = Promise.withResolvers<Ending>();
        const pipes = { input: toChild.reader, output: collected().writer };
        const ended = code(async () => {
            await serveRoot({ context, guard: guarded(), programs }, pipes, signals);
        });
        await toChild.writer.write(
            new TextEncoder().encode(`${plan}{"run":["apt-get","install","git"]}\n`),
        );

        // When - it is terminated while its step runs
        await running;
        signal('SIGTERM');
        const told = await ended;
        await toChild.writer.close();

        // Then - the step ended before the rights were first given back
        expect([told, said.slice(0, 4)]).toStrictEqual([
            interrupted.code,
            ['asked', 'step', 'step ended', 'given back'],
        ]);
    });

    test('the input ending while a step runs interrupts the plan with hangup: the step is ended and the rights given back', async () => {
        // Given - a child whose step runs until its context ends
        const said: string[] = [];
        const { promise: running, resolve: started } = Promise.withResolvers<undefined>();
        const programs: Runner = {
            run: async (asked, command) => {
                const args = command.args ?? [];
                if (args.includes('-v') || args.includes('-k')) {
                    said.push(args.includes('-v') ? 'asked' : 'given back');
                    return await Promise.resolve({ errors: '', exit: 0, output: '' });
                }
                said.push('step');
                started(undefined);
                const { promise: aborted, resolve } = Promise.withResolvers<undefined>();
                asked.signal.addEventListener('abort', () => {
                    resolve(undefined);
                });
                await aborted;
                said.push('step ended');
                throw new Error('ended');
            },
        };
        const toChild = pipe();
        const answered = collected();
        const ended = thrown(async () => {
            await serveRoot(
                { context, guard: guarded(), programs },
                { input: toChild.reader, output: answered.writer },
                undefined,
            );
        });
        await toChild.writer.write(
            new TextEncoder().encode(`${plan}{"run":["apt-get","install","git"]}\n`),
        );

        // When - the engine's end of its input closes while the step runs
        await running;
        await toChild.writer.close();
        const told = held(await ended);

        // Then - a hang-up interrupted the plan, the step ended before the rights went back, and was never answered
        expect([told?.mode.code, told?.message, said.slice(0, 4), answered.said()]).toStrictEqual([
            interrupted.code,
            interrupted.of('hangup').message,
            ['asked', 'step', 'step ended', 'given back'],
            '{}\n',
        ]);
    });

    test('a guard whose bytes are not the ones the build fixed runs no step as root', async () => {
        // Given - a plan of one step, and a guard whose digest does not match
        const { mac } = host(0, 0);
        const answered = collected();
        const written = `${plan}{"run":["apt-get","install","git"]}\n`;

        // When - the child reads the plan and the step
        await serveRoot(
            { context, guard: guarded(false), programs: mac },
            { input: heldOpen(written, answered), output: answered.writer },
            undefined,
        );

        // Then - it refused the plan before the owner was asked anything, and only gave the rights back
        expect([answered.said(), lines(mac.asked())]).toStrictEqual([
            '{"refused":true}\n',
            ['/usr/bin/sudo -k'],
        ]);
    });

    test("the question shows a guard's path that is not plain quoted, as a step's words are", async () => {
        // Given - a guard whose path holds a space
        const { mac } = host(0, 0);
        const guard = { ...guarded(), path: '/Applications/Spwn Next.app/spwn-supervise' };
        const pipes = { input: text(plan), output: collected().writer };

        // When - the child asks for the rights
        await serveRoot({ context, guard, programs: mac }, pipes, undefined);

        // Then - the question shows the path in quotes, so where it ends is plain
        expect(mac.asked()[0]?.args?.[2]).toContain(
            `Spwn's guard "/Applications/Spwn Next.app/spwn-supervise", which ends`,
        );
    });

    test('a step whose sudo ends 137 is answered unsupervised', async () => {
        // Given - a host whose sudo answers each step 137, as when its guard was killed
        const { mac } = host(0, 0, 137);
        const answered = collected();

        // When - the child runs the step
        const written = `${plan}{"run":["apt-get","install","git"]}\n`;
        await serveRoot(
            { context, guard: guarded(), programs: mac },
            { input: heldOpen(written, answered), output: answered.writer },
            undefined,
        );

        // Then - the answer says the guard was killed
        expect(answered.said()).toBe('{}\n{"output":"done","exit":137,"unsupervised":true}\n');
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: an interrupt', async () => {
        // Given - the child of a plan that holds the rights
        // When - it is interrupted
        const { ran, told } = await signalled('SIGINT');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: a termination', async () => {
        // Given - the child of a plan that holds the rights
        // When - it is terminated
        const { ran, told } = await signalled('SIGTERM');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: the hang-up of the terminal it was started from', async () => {
        // Given - the child of a plan that holds the rights
        // When - the terminal it was started from hangs up
        const { ran, told } = await signalled('SIGHUP');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });

    test('a step crosses with its input, which no word of its sudo nor of the question holds, and another input is another step', async () => {
        // Given - a plan of one step handed an input, then the step with it, with another, and with none
        const { mac } = host(0, 0);
        const secret = ['orchid', 'lantern'].join('-');
        const [input, other] = [secret, 'other'].map((one) => Buffer.from(one).toString('base64'));
        const run = ['fetch', '-K', '-'];
        const asked = [
            { askpass: '/opt/spwn/ask', steps: [{ does: 'fetch it', input, run }] },
            { input, run },
            { input: other, run },
            { run },
        ];
        const answered = collected();

        // When - the child reads them to their end
        await serveRoot(
            { context, guard: guarded(), programs: mac },
            {
                input: heldOpen(
                    `${asked.map((one) => JSON.stringify(one)).join('\n')}\n`,
                    answered,
                ),
                output: answered.writer,
            },
            undefined,
        );

        // Then - the first alone ran, fed by its input, and nothing the process list shows holds it
        expect(answered.said()).toBe('{}\n{"output":"done"}\n{"refused":true}\n{"refused":true}\n');
        const fed = mac.asked().filter((command) => command.input !== undefined);
        expect(
            fed.map((command) => new TextDecoder().decode(command.input?.reveal())),
        ).toStrictEqual([secret]);
        const listed = JSON.stringify(mac.asked().map((command) => [command.args, command.env]));
        expect(listed).not.toContain(secret);
        expect(listed).toContain('its input given privately');
    });
});
