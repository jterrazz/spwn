import { held } from '../../../../../kernel/failure/failure.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { admin, command, context, GuestRun } from '../../../__tests__/environment/plan.ts';
import { code, thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { guest } from '../../../composition.ts';
import { notMade, rootRefused, tooLong } from '../../../contract/errors.ts';
import type { KernelClock } from '../../../contract/kernel.ts';
import type { Ran } from '../../../contract/local.ts';
import type { GuestRun as Runs } from '../../../contract/root.ts';
import { unasked, unwatched } from '../../../internal/application/root/steps.ts';

type Clock = Pick<KernelClock, 'now' | 'timer'>;

// value: a clock at the start of time whose timer fires only once it is cancelled: no step reaches its bound.
const still: Clock = {
    now: () => 0,
    timer: async (_at, cancelled) => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        cancelled?.addEventListener('abort', () => {
            resolve(undefined);
        });
        await promise;
    },
};

// value: a clock at the start of time whose timer fires at once, so every step is past its bound; each time it was
// set for is written.
function elapsed(set: number[]): Clock {
    return {
        now: () => 0,
        timer: async (at) => {
            set.push(at);
            await Promise.resolve();
        },
    };
}

// value: a guest whose sudo refuses every step.
const refusing = async (): Promise<Ran> =>
    await Promise.resolve({ errors: 'sudo: a password is required\n', exit: 1, output: '' });

// value: a guest whose run of a step answers only once it is ended.
const endless = async (running: typeof context): Promise<Ran> => {
    const { promise, resolve } = Promise.withResolvers<Ran>();
    running.signal.addEventListener('abort', () => {
        resolve({ errors: '', exit: 0, output: '' });
    });
    return await promise;
};

describe('guest', () => {
    test('a root step in a guest that runs past its bound is ended at the bound and refused in the words of its bound', async () => {
        // Given - a guest Spwn made, whose run of a step never ends until it is ended, and a clock past every bound
        const [set, ended]: [number[], string[]] = [[], []];
        const hanging = async (running: typeof context): Promise<Ran> => {
            const { promise, resolve } = Promise.withResolvers<Ran>();
            running.signal.addEventListener('abort', () => {
                ended.push('ended');
                resolve({ errors: '', exit: 0, output: 'late' });
            });
            return await promise;
        };
        const authorized = await guest('dev', true, hanging, elapsed(set)).authorize(context, [
            admin('upgrade', 'apt-get', 'upgrade', '-y'),
        ]);

        // When - its step runs
        const told = held(
            await thrown(
                async () => await authorized.run(context, command('apt-get', 'upgrade', '-y')),
            ),
        );

        // Then - the step was ended at its bound of thirty minutes, and refused as too long, its words named
        expect([told?.mode.code, told?.message, set, ended]).toStrictEqual([
            tooLong.code,
            'system.too-long: dev: apt-get upgrade -y, past 30 minutes',
            [1_800_000],
            ['ended'],
        ]);
    });

    test('a step that runs past its bound names its address without what the address hides', async () => {
        // Given - a step handed an address with a query, which never ends until it is ended
        const secret = ['orchid', 'lantern', 'velvet'].join('-');
        const words = ['fetch', `https://get.example/app.pkg?k=${secret}`] as const;
        const authorized = await guest('dev', true, endless, elapsed([])).authorize(context, [
            admin('fetch it', ...words),
        ]);

        // When - its step runs
        const told = held(
            await thrown(async () => await authorized.run(context, command(...words))),
        );

        // Then - the refusal names its place alone
        expect(told?.message).toBe(
            'system.too-long: dev: fetch https://get.example/app.pkg?withheld, past 30 minutes',
        );
    });

    test('a refusal names the address a step is handed without what the address hides', async () => {
        // Given - a step handed an address with a query, in a guest whose sudo refuses it
        const secret = ['orchid', 'lantern', 'velvet'].join('-');
        const words = ['fetch', `https://get.example/app.pkg?k=${secret}`] as const;
        const authorized = await guest('dev', true, refusing, still).authorize(context, [
            admin('fetch it', ...words),
        ]);

        // When - it runs, and a host with no face to ask is handed the same plan
        const told = held(
            await thrown(async () => await authorized.run(context, command(...words))),
        );
        const said = `${told?.message ?? ''} ${unasked([admin('fetch it', ...words)])} ${unwatched([admin('fetch it', ...words)])}`;

        // Then - each names its place alone
        expect(said.split('https://get.example/app.pkg?withheld')).toHaveLength(4);
        expect(said).not.toContain(secret);
    });

    test('testAGuestSpwnMadeRunsAsRootBySudoNAskingNothing', async () => {
        // Given - a guest Spwn made, and a plan of one admin step
        const run = new GuestRun();

        // When - it is authorized, its step runs, another command is tried, it ends, and its step is tried again
        const authorized = await guest('dev', true, run.run, still).authorize(context, [
            admin('install git', 'apt-get', 'install', '-y', 'git'),
        ]);
        const asked = run.ran.length;
        const ran = await authorized.run(context, command('apt-get', 'install', '-y', 'git'));
        const other = await code(
            async () => await authorized.run(context, command('apt-get', 'remove', '-y', 'git')),
        );
        await authorized.end(context);
        const afterEnd = await code(
            async () => await authorized.run(context, command('apt-get', 'install', '-y', 'git')),
        );

        // Then - nothing ran to authorize it, its step ran behind `sudo -n --`, and the rest was refused
        expect([asked, ran.output, other, afterEnd]).toStrictEqual([
            0,
            'done',
            rootRefused.code,
            rootRefused.code,
        ]);
        expect(run.ran).toStrictEqual([['sudo', '-n', '--', 'apt-get', 'install', '-y', 'git']]);
    });

    // value: what the guest answers, and whether sudo is the one that refused.
    test.each([
        ['sudo: a password is required\n', '', true],
        ['sudo: unable to resolve host dev\nsudo: a password is required\n', '', true],
        ['sudo: unable to resolve host dev: Name or service not known\n', '', false],
        ['E: Unable to locate package git\n', '', false],
        ['sudo: a password is required\n', 'done', false],
        ['sudo: env: command not found\n', '', false],
        ['sudo: unable to resolve host dev\nsudo: env: command not found\n', '', false],
    ])(
        'a step that ends with %j and %j is refused by sudo: %s',
        async (errors, output, refused) => {
            // Given - a guest whose sudo rule may not cover the step
            const answers = async (): Promise<Ran> =>
                await Promise.resolve({ errors, exit: 1, output });
            const authorized = await guest('dev', true, answers, still).authorize(context, [
                admin('install git', 'env', 'apt-get', 'install', 'git'),
            ]);

            // Then - the refusal names the step, sudo's own words and the rule to look at; another failure is an answer
            const told = held(
                await authorized
                    .run(context, command('env', 'apt-get', 'install', 'git'))
                    .then(() => undefined)
                    .catch((error: unknown) => error),
            );
            expect(told?.message).toBe(
                refused
                    ? 'system.root-refused: dev: env apt-get install git: sudo: a password is required. The sudo rule of this machine has to allow every command without a password (NOPASSWD: ALL). One for apt-get alone does not cover this step'
                    : undefined,
            );
        },
    );

    test('testAGuestSpwnDidNotMakeIsRefusedAndNothingRuns', async () => {
        // Given - a guest whose record does not say Spwn made it
        const run = new GuestRun();

        // When - a plan is authorized there
        const told = held(
            await thrown(
                async () =>
                    await guest('borrowed', false, run.run, still).authorize(context, [
                        admin('install git', 'apt-get', 'install', 'git'),
                    ]),
            ),
        );

        // Then - it is refused by name, and nothing ran
        expect([told?.mode.code, told?.message, run.ran.length]).toStrictEqual([
            notMade.code,
            'system.not-made: borrowed',
            0,
        ]);
    });

    test('a root step of a guest is handed the input of its plan, beside the words of its sudo', async () => {
        // Given - a plan of one step handed an input, in a guest whose sudo takes it
        const input = hold('', new TextEncoder().encode('orchid-lantern'));
        const words = ['fetch', '-K', '-'] as const;
        const ran: unknown[] = [];
        const taking: Runs = async (_context, argv, given) => {
            ran.push([argv, given]);
            return await Promise.resolve({ errors: '', exit: 0, output: '' });
        };
        const step = admin('fetch it', ...words);
        const authorized = await guest('dev', true, taking, still).authorize(context, [
            { ...step, command: { ...step.command, input } },
        ]);

        // When - it runs with that input, then with none
        await authorized.run(context, { ...command(...words), input });
        const told = held(
            await thrown(async () => await authorized.run(context, command(...words))),
        );

        // Then - the first was handed it, and the second is no step of the plan
        expect(ran.at(-1)).toStrictEqual([['sudo', '-n', '--', ...words], input]);
        expect(told?.mode.code).toBe(rootRefused.code);
    });
});
