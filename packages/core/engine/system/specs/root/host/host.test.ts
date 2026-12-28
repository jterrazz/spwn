import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import {
    admin,
    command,
    context,
    GuestRun,
    host,
    pipe,
} from '../../../__tests__/environment/plan.ts';
import { code, lines, thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { createRoot, realKernel } from '../../../composition.ts';
import { rootKept, rootRefused, rootUnsupervised } from '../../../contract/errors.ts';
import type { Child } from '../../../contract/root.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';

// value: the sentence the question says of the guard the steps run under, by its absolute path.
const guardSentence =
    " Each step runs under Spwn's guard /opt/spwn/spwn-supervise, which ends the processes a step started and left, at its end or when the plan is interrupted; a service handed to the system is not ended.";

// value: the roots of the hosts of one engine, whose plans hold root one at a time.
function roots(): ReturnType<typeof createRoot> {
    return createRoot(realKernel(ending));
}

describe('host', () => {
    test('testAHostPlanOfTwoAdminStepsAsksOnceAndGivesItBackAtItsEnd', async () => {
        // Given - a host whose sudo gives the rights and gives them back, and a plan of two admin steps
        const { mac, start } = host(0, 0);
        const steps = [
            admin('install git', 'apt-get', 'install', 'git'),
            admin('fill 100% of the disk', 'pmset', '-a', 'disablesleep', '1 2'),
        ];

        // When - the plan is authorized, each step runs, and it ends twice
        const authorized = await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps);
        for (const step of steps) {
            await authorized.run(context, step.command);
        }
        await authorized.end(context);
        await authorized.end(context);
        const afterEnd = await code(
            async () => await authorized.run(context, steps[0]?.command ?? command('')),
        );

        // Then - it asked once naming both steps, ran each under the guard, gave the rights back, and refuses a run
        expect(lines(mac.asked())).toStrictEqual([
            `/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to run install git (apt-get install git); fill 100%% of the disk (pmset -a disablesleep "1 2").${guardSentence} Password:  -v`,
            '/usr/bin/sudo -n -- /opt/spwn/spwn-supervise -- /usr/bin/apt-get install git',
            '/usr/bin/sudo -n -- /opt/spwn/spwn-supervise -- /usr/bin/pmset -a disablesleep 1 2',
            '/usr/bin/sudo -k',
        ]);
        expect(mac.asked()[0]?.env).toStrictEqual(['SUDO_ASKPASS=/opt/spwn/ask']);
        expect([afterEnd, mac.asked().length]).toStrictEqual([rootRefused.code, 4]);
    });

    test('testAProgramThatOpensWithADashIsRefusedBeforeAnythingIsAsked', async () => {
        // Given - a plan whose second admin step names `-e`, on a host and in a guest Spwn made
        const steps = [
            admin('install git', 'apt-get', 'install', 'git'),
            admin('edit the rules', '-e'),
        ];
        const { mac, start } = host(0, 0);
        const run = new GuestRun();

        // When - each authorizes it
        const onHost = await code(
            async () => await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps),
        );
        const inGuest = await code(
            async () => await roots().guest('dev', true, run.run).authorize(context, steps),
        );

        // Then - both refuse it, and nothing was asked or run
        expect([onHost, mac.asked().length, inGuest, run.ran.length]).toStrictEqual([
            rootRefused.code,
            0,
            rootRefused.code,
            0,
        ]);
    });

    test('testARefusedAuthorizationRunsNoStep', async () => {
        // Given - a host whose sudo refuses the rights, and a host with no face that asks
        const { mac, start } = host(1, 0);
        let started = false;
        const unasked = roots().hostOf(async () => {
            started = true;
            return await Promise.reject(new Error('started'));
        }, '');
        const steps = [admin('install git', 'apt-get', 'install', 'git')];

        // When - each is asked for a plan
        const refused = await code(
            async () => await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps),
        );
        const withNoFace = await code(async () => await unasked.authorize(context, steps));

        // Then - the first asked once and gave back, the second started no child, and both refused
        expect(refused).toBe(rootRefused.code);
        expect(lines(mac.asked())).toStrictEqual([
            `/usr/bin/sudo -A -p Spwn asks the rights of an administrator for this plan alone, to run install git (apt-get install git).${guardSentence} Password:  -v`,
            '/usr/bin/sudo -k',
        ]);
        expect([withNoFace, started]).toStrictEqual([rootRefused.code, false]);
    });

    test('a plan on a host with no face that draws the question is refused saying so, with its steps and no word of a prompt', async () => {
        // Given - a host with no face that asks, and a plan of one admin step
        const unasked = roots().hostOf(async () => await Promise.reject(new Error('started')), '');
        const steps = [admin('install git', 'apt-get', 'install', 'git')];

        // When - it is asked for the plan
        const refused = held(await thrown(async () => await unasked.authorize(context, steps)));

        // Then - the refusal says no face draws the question and names the step, never the question a face would draw
        expect(refused?.mode.code).toBe(rootRefused.code);
        expect(refused?.subject).toBe(
            'no face of Spwn on this Mac draws the question of the rights of an administrator, so none was asked, for this plan: install git (apt-get install git)',
        );
    });

    test("a plan of a run nobody watches, as the night's, is refused before any child starts and the owner is never asked, whatever program a face names", async () => {
        // Given - a host whose face names a program to ask through, and a plan of one admin step
        const { mac, start } = host(0, 0);
        let started = false;
        const named = roots().hostOf(async () => {
            started = true;
            return await start();
        }, '/opt/spwn/ask');
        const steps = [admin('install git', 'apt-get', 'install', 'git')];

        // When - it is asked for the plan in a context whose word is withheld, as the night's is
        const refused = held(
            await thrown(async () => await named.authorize(withheld(context), steps)),
        );

        // Then - refused saying nobody is there, naming the step; no child started, sudo never ran
        expect(refused?.mode.code).toBe(rootRefused.code);
        expect(refused?.subject).toBe(
            'nobody watches this run, so nobody is there to give the rights of an administrator and none was asked, for this plan: install git (apt-get install git)',
        );
        expect([started, mac.asked().length]).toStrictEqual([false, 0]);
    });

    test('testAnAuthorizationThatCannotBeGivenBackSaysSo', async () => {
        // Given - a host whose sudo cannot give the rights back
        const { start } = host(0, 1);
        const authorized = await roots()
            .hostOf(start, '/opt/spwn/ask')
            .authorize(context, [admin('install git', 'apt-get', 'install', 'git')]);

        // When - the plan ends
        const ended = await code(async () => {
            await authorized.end(context);
        });

        // Then - it says the rights were kept
        expect(ended).toBe(rootKept.code);
    });

    test('testOnePlanHoldsRootAtATime', async () => {
        // Given - the roots of one engine, a plan that holds root, and a second plan whose context ends while it waits
        const root = roots();
        const { start } = host(0, 0);
        const steps = [admin('install git', 'apt-get', 'install', 'git')];
        const first = await root.hostOf(start, '/opt/spwn/ask').authorize(context, steps);
        const [waited, cancel] = withCancel(context);

        // When - the second asks while the first holds root, then a third once the first ended
        const second = thrown(
            async () => await root.hostOf(start, '/opt/spwn/ask').authorize(waited, steps),
        );
        cancel();
        const refused = held(await second);
        await first.end(context);
        const third = await root.hostOf(start, '/opt/spwn/ask').authorize(context, steps);
        await third.end(context);

        // Then - the second was refused for its context, and the third held root
        expect([refused?.mode.code, refused?.unwrap()]).toStrictEqual([
            rootRefused.code,
            waited.signal.reason,
        ]);
    });

    test('the hold on root is the composition that made it: a root composed apart holds its own', async () => {
        // Given - a plan that holds root through the roots of one engine
        const { start } = host(0, 0);
        const steps = [admin('install git', 'apt-get', 'install', 'git')];
        const first = await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps);

        // When - roots composed apart are asked for a plan while the first holds root
        const apart = await code(async () => {
            const given = await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps);
            await given.end(context);
        });
        await first.end(context);

        // Then - it held root at once and gave it back, since no module holds a hold of its own
        expect(apart).toBe('');
    });

    test('two runs of one plan at once each read the answer to their own step, however long the first one is', async () => {
        // Given - a child that answers the plan, then the step `a` with 400 KB in two writes, and the step `b` with `b`
        const encoder = new TextEncoder();
        const long = 'a'.repeat(400_000);
        const answering = async (): Promise<Child> => {
            const toChild = pipe();
            const toEngine = pipe();
            const done = (async (): Promise<void> => {
                const decoder = new TextDecoder();
                for (
                    let bytes = await toChild.reader.read();
                    bytes !== undefined;
                    bytes = await toChild.reader.read()
                ) {
                    const line = decoder.decode(bytes);
                    if (line.includes('askpass')) {
                        await toEngine.writer.write(encoder.encode('{}\n'));
                    } else if (line.includes('"a"]')) {
                        await toEngine.writer.write(encoder.encode(`{"output":"${long}`));
                        await Bun.sleep(20);
                        await toEngine.writer.write(encoder.encode('"}\n'));
                    } else {
                        await toEngine.writer.write(encoder.encode('{"output":"b"}\n'));
                    }
                }
                await toEngine.writer.close();
            })();
            return await Promise.resolve({
                in: toChild.writer,
                out: toEngine.reader,
                wait: async () => {
                    await done;
                },
            });
        };
        const authorized = await roots()
            .hostOf(answering, '/opt/spwn/ask')
            .authorize(context, [admin('say a', 'printf', 'a'), admin('say b', 'printf', 'b')]);

        // When - both steps are run at once
        const [a, b] = await Promise.all([
            authorized.run(context, command('printf', 'a')),
            authorized.run(context, command('printf', 'b')),
        ]);
        await authorized.end(context);

        // Then - each read its own answer
        expect([a.output.length, b.output]).toStrictEqual([long.length, 'b']);
    });

    test('a program named by a path that does not start at the root is refused before anything is asked', async () => {
        // Given - a plan whose step runs `./id`, which root would run from the folder the engine runs in
        const steps = [admin('say who runs it', './id', '-u')];
        const { mac, start } = host(0, 0);
        const run = new GuestRun();

        // When - a host and a guest Spwn made authorize it
        const onHost = await code(
            async () => await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps),
        );
        const inGuest = await code(
            async () => await roots().guest('dev', true, run.run).authorize(context, steps),
        );

        // Then - both refuse it, and nothing was asked or run
        expect([onHost, mac.asked().length, inGuest, run.ran.length]).toStrictEqual([
            rootRefused.code,
            0,
            rootRefused.code,
            0,
        ]);
    });

    test('testAHostRunsOnlyTheStepsOfItsPlan', async () => {
        // Given - a child that answers every line as done, counting the lines it is written
        let written = 0;
        const yielding = async (): Promise<Child> => {
            const toChild = pipe();
            const toEngine = pipe();
            const done = (async (): Promise<void> => {
                for (
                    let bytes = await toChild.reader.read();
                    bytes !== undefined;
                    bytes = await toChild.reader.read()
                ) {
                    written += 1;
                    await toEngine.writer.write(new TextEncoder().encode('{}\n'));
                }
                await toEngine.writer.close();
            })();
            return await Promise.resolve({
                in: toChild.writer,
                out: toEngine.reader,
                wait: async () => {
                    await done;
                },
            });
        };
        const authorized = await roots()
            .hostOf(yielding, '/opt/spwn/ask')
            .authorize(context, [admin('install git', 'apt-get', 'install', 'git')]);

        // When - a command the plan did not name is run
        const told = await code(
            async () => await authorized.run(context, command('rm', '-rf', '/')),
        );
        await authorized.end(context);

        // Then - it was refused before the child was asked
        expect([told, written]).toStrictEqual([rootRefused.code, 1]);
    });

    test("a plan's question names the guard by its absolute path exactly once, whatever the number of steps", async () => {
        // Given - a host and a plan of three admin steps
        const { mac, start } = host(0, 0);
        const steps = [
            admin('say who runs it', '/usr/bin/id', '-u'),
            admin('say its group', '/usr/bin/id', '-g'),
            admin('install git', 'apt-get', 'install', 'git'),
        ];

        // When - the plan is authorized and ends
        const authorized = await roots().hostOf(start, '/opt/spwn/ask').authorize(context, steps);
        await authorized.end(context);
        const asked = mac.asked()[0]?.args?.[2] ?? '';

        // Then - the guard's path is said once, in the guard's sentence, before the password is asked
        expect([
            asked.split('/opt/spwn/spwn-supervise').length - 1,
            asked.endsWith(`${guardSentence} Password: `),
        ]).toStrictEqual([1, true]);
    });

    test('a request whose words name another guard is no step of the plan: it is refused and nothing runs', async () => {
        // Given - a plan of one admin step, authorized
        const { mac, start } = host(0, 0);
        const authorized = await roots()
            .hostOf(start, '/opt/spwn/ask')
            .authorize(context, [admin('install git', 'apt-get', 'install', 'git')]);

        // When - a run names another guard before the step's own words
        const told = await code(
            async () =>
                await authorized.run(
                    context,
                    command('/tmp/spwn-supervise', '--', 'apt-get', 'install', 'git'),
                ),
        );
        await authorized.end(context);

        // Then - it was refused, and only the rights were asked and given back
        expect([told, lines(mac.asked()).length]).toStrictEqual([rootRefused.code, 2]);
    });

    test('a step whose sudo ends 137 had its guard killed: it fails as unsupervised, never as a step that ran', async () => {
        // Given - a host whose sudo answers each step 137, as it does when the guard was killed
        const { start } = host(0, 0, 137);
        const authorized = await roots()
            .hostOf(start, '/opt/spwn/ask')
            .authorize(context, [admin('install git', 'apt-get', 'install', 'git')]);

        // When - the step runs
        const told = await code(
            async () => await authorized.run(context, command('apt-get', 'install', 'git')),
        );
        await authorized.end(context);

        // Then - it failed as a step whose processes may still run as root
        expect(told).toBe(rootUnsupervised.code);
    });

    test('a step run by env whose guard was killed is named by every word, never by env alone', async () => {
        // Given - a host whose sudo answers 137, and a step whose messages alone are asked in English
        const { start } = host(0, 0, 137);
        const words = ['LC_MESSAGES=C', 'apt-get', 'install', 'git'] as const;
        const authorized = await roots()
            .hostOf(start, '/opt/spwn/ask')
            .authorize(context, [admin('install git', 'env', ...words)]);

        // When - the step runs
        const told = await authorized.run(context, command('env', ...words)).catch(String);
        await authorized.end(context);

        // Then - the failure says what may still run
        expect(told).toContain('env LC_MESSAGES=C apt-get install git');
    });
});
