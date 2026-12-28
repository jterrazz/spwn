import { spawn } from 'node:child_process';
import { once } from 'node:events';

import { interrupted } from '../../../../../engine/system/contract/errors.ts';
import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import type { Program } from '../../../__tests__/environment/runner.adapter.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import { hosting, none } from '../../../__tests__/hypervisor/told.ts';
import { over } from '../../../composition.ts';
import { bounded } from '../../../internal/application/bounded.ts';
import { onLoan } from '../../../internal/application/lent.ts';
import type { Pace } from '../../../internal/infrastructure/tart/limits.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';

const context = background();

// value: a millisecond of the proof stands for a second of a wait.
async function passed(ms: number): Promise<void> {
    await Bun.sleep(ms / 1000);
}

const quick: Pace = async (ms, cancelled) => {
    const ended = cancelled.aborted ? [] : once(cancelled, 'abort');
    await Promise.race([ended, passed(ms)]);
};

// value: how an act ended: its failure's code and words, or `ended`.
async function said(act: Promise<unknown>): Promise<string> {
    try {
        await act;
        return 'ended';
    } catch (error) {
        const failure = held(error);
        return failure === undefined
            ? String(error)
            : `${failure.mode.code} ${failure.subject ?? ''}`;
    }
}

type Hangs = (command: Command) => 'forever' | 'until ended' | undefined;

// value: a computer whose `tart` hangs at the commands told: until it is ended, or past that too, as a program stuck
// on a disk. `ended` holds the first two words of each run that was told to end.
class Hanging extends Runner {
    readonly ended: string[] = [];
    readonly hung: Command[] = [];
    readonly #hangs: Hangs;

    constructor(hangs: Hangs, program?: Program) {
        super({ [binary]: program ?? { answers: none } });
        this.#hangs = hangs;
    }

    override async run(asked: Context, command: Command): Promise<Ran> {
        const hangs = this.#hangs(command);
        if (hangs === undefined) {
            return await super.run(asked, command);
        }
        this.hung.push(command);
        if (!asked.signal.aborted) {
            await once(asked.signal, 'abort');
        }
        this.ended.push(command.args?.slice(0, 2).join(' ') ?? '');
        if (hangs === 'forever') {
            await Promise.withResolvers<never>().promise;
        }
        throw interrupted.of(command.program);
    }
}

function tarting(hangs: Hangs, program?: Program) {
    const runner = new Hanging(hangs, program);
    return { runner, tart: createTart(runner, data, binary, { ...hosting, pace: quick }) };
}

const verbs = (verb: string) => (command: Command) =>
    command.args?.[0] === verb ? ('until ended' as const) : undefined;

describe('limits', () => {
    test('a run of tart that hangs is ended in the time of its act, and says what was left undone', async () => {
        // Given - a `tart` each of whose acts hangs
        const { runner, tart } = tarting(() => 'until ended');

        // When - each act that waits on it is asked
        const ends = [
            await said(tart.guests(context)),
            await said(tart.stop(context, 'dev')),
            await said(tart.address(context, 'dev', 'behind', 120)),
            await said(tart.delete(context, 'dev')),
        ];

        // Then - each is answered, and its run was ended
        expect(ends).toStrictEqual([
            'hypervisor.stalled tart list gave no sign for 20 s and was ended; nothing was read',
            'hypervisor.stalled dev: tart stop gave no sign for 60 s and was ended; the machine may still run',
            'hypervisor.stalled dev: tart ip gave no sign for 150 s and was ended; its address was not read',
            'hypervisor.stalled dev: tart delete gave no sign for 300 s and was ended; it may be half done',
        ]);
        expect(runner.ended).toStrictEqual([
            'list --format',
            'stop --timeout',
            'ip dev',
            'delete dev',
        ]);
    });

    test('a run the system cannot end yet is let go of, by its time or by its caller', async () => {
        // Given - a `tart` that hangs and outlives its end
        const { tart } = tarting(() => 'forever');
        const [cancelled, cancel] = withCancel(context);

        // When - a stop meets its time, and a command is cancelled
        const stopped = await said(tart.stop(context, 'dev'));
        const running = said(tart.exec(cancelled, 'dev', ['make']));
        cancel();
        const cut = await running;

        // Then - both are answered
        expect([stopped, cut]).toStrictEqual([
            'hypervisor.stalled dev: tart stop gave no sign for 60 s and was told to end and has not yet; the machine may still run',
            `system.interrupted ${binary}`,
        ]);
    });

    test('a clone that hangs is ended, and its name is free for the next one', async () => {
        // Given - a `tart` whose first clone hangs
        let clones = 0;
        const { tart } = tarting(({ args }) => {
            clones += args?.[0] === 'clone' ? 1 : 0;
            return args?.[0] === 'clone' && clones === 1 ? 'until ended' : undefined;
        });

        // When - it is asked, then asked again
        const first = await said(tart.create(context, 'dev', 'base'));
        await said(tart.create(context, 'dev', 'base'));

        // Then - the first said why, and the second was run
        expect([first, clones]).toStrictEqual([
            'hypervisor.stalled dev: tart clone gave no sign for 300 s and was ended; the machine or image may not be made',
            2,
        ]);
    });

    test('a clone lasts as long as it says a word or its disk grows, and no longer', async () => {
        // Given - a clone that says a word now and then for three limits, and one whose disk grows as long
        const folder = await disk('spwn');
        const ends: string[] = [];
        const signs = {
            disk: (sign: number) => {
                folder.lay('vms/tmp/a/disk.img', new Uint8Array(sign * 65_536).fill(1), 0o600);
            },
            word: (_sign: number, { heard }: Command) => {
                heard?.('12%\n');
            },
        };

        for (const sign of [signs.word, signs.disk]) {
            const runner = new Runner({
                [binary]: {
                    answers: async (command) => {
                        for (let at = 1; command.args?.[0] === 'clone' && at <= 6; at += 1) {
                            await passed(150_000);
                            sign(at, command);
                        }
                        return command.args?.[0] === 'clone'
                            ? { errors: 'no such image', exit: 1, output: '' }
                            : none(command);
                    },
                },
            });
            const tart = createTart(runner, data, binary, { ...hosting, pace: quick }).reads(
                folder.files,
            );

            // When - each is asked
            ends.push(await said(tart.create(context, 'dev', 'base')));
        }

        // Then - both ended as `tart` said, never by their time
        expect(ends).toStrictEqual([
            'Error: tart clone: no such image',
            'Error: tart clone: no such image',
        ]);
    });

    test('a list that hangs holds no act on a machine whose state the disk tells', async () => {
        // Given - a `tart` whose list hangs, a machine that stands stopped and one whose run holds its lock
        const folder = await disk('spwn');
        for (const name of ['dev', 'lab']) {
            folder.lay(`vms/vms/${name}/config.json`, '{"os":"linux"}', 0o600);
            folder.lay(`vms/vms/${name}/disk.img`, new Uint8Array(2_000_000).fill(1), 0o600);
        }
        const locker = spawn('python3', [
            '-c',
            'import fcntl,sys\nf=open(sys.argv[1],"r+")\nfcntl.lockf(f,fcntl.LOCK_EX)\nprint("held",flush=True)\nsys.stdin.read()',
            `${folder.root}/vms/vms/lab/config.json`,
        ]);
        await once(locker.stdout, 'data');
        const { runner, tart } = tarting(verbs('list'));
        tart.reads(folder.files);

        // When - the machines are listed, then the stopped one is stopped again
        const guests = await tart.guests(context);
        const stopped = await said(over(tart).stop(context, 'dev'));
        locker.stdin.end();
        await once(locker, 'exit');

        // Then - each is told as it stands, the stop is done, and one hung list was waited for
        expect(guests.map(({ disk: size, name, running }) => [name, running, size])).toStrictEqual([
            ['dev', false, 1],
            ['lab', true, 1],
        ]);
        expect(stopped).toBe('ended');
        expect(runner.hung).toHaveLength(1);
    });

    test('a list that hangs is the answer when the lock of one machine cannot be read', async () => {
        // Given - a `tart` whose list hangs, and a machine whose stamp says nothing of its lock
        const folder = await disk('spwn');
        folder.lay('vms/vms/dev/config.json', '{"os":"linux"}', 0o600);
        const { tart } = tarting(verbs('list'));
        tart.reads(
            new Proxy(folder.files, {
                get: (files, key): unknown => {
                    const own: unknown = Reflect.get(files, key, files);
                    if (key === 'fileStamp') {
                        return async () => await Promise.resolve('["1",2,3,null]');
                    }
                    return typeof own === 'function' ? own.bind(files) : own;
                },
            }),
        );

        // When - the machines are listed
        const listed = await said(tart.guests(context));

        // Then - the list is said to hang, and dev is never told as stopped
        expect(listed).toBe(
            'hypervisor.stalled tart list gave no sign for 20 s and was ended; nothing was read',
        );
    });

    test('an image fetched is never deleted once the list that tells its use hangs', async () => {
        // Given - an image Spwn fetched, and a `tart` whose list answers once, then hangs
        const source = `ghcr.io/cirruslabs/ubuntu@sha256:${'a'.repeat(64)}`;
        const folder = await disk('spwn');
        const kept = `vms/cache/OCIs/${source.replace('@', '/')}`;
        folder.lay(`${kept}/disk.img`, new Uint8Array(2_000_000).fill(1), 0o600);
        folder.lay(`${kept}/.spwn-fetched`, 'mark', 0o600);
        const asked: string[] = [];
        const { tart } = tarting(
            ({ args: [verb = ''] = [] }) => {
                asked.push(verb);
                return verb === 'list' && asked.length > 1 ? 'until ended' : undefined;
            },
            { says: JSON.stringify([{ Name: source, Running: false, Source: 'OCI' }]) },
        );
        tart.reads(folder.files);

        // When - it is freed, then the images kept are listed
        const ends = [
            await said(tart.pulls.free(context, source, async () => await Promise.resolve(true))),
            await said(tart.pulls.list(context)),
        ];

        // Then - both say the list, and nothing was deleted
        const stalled =
            'hypervisor.stalled tart list gave no sign for 20 s and was ended; nothing was read';
        expect(ends.map((end) => end.includes(stalled))).toStrictEqual([true, true]);
        expect(asked).toStrictEqual(['list', 'list', 'list']);
    });

    test('the run of a machine is never held to a time', async () => {
        // Given - a `tart` whose run lasts, listed running
        const { runner, tart } = tarting(verbs('run'), {
            says: '[{"Name":"dev","Source":"local","Running":true}]',
        });

        // When - it is booted, and more than every limit passes
        await tart.boot(context, 'dev', []);
        await passed(400_000);

        // Then - nothing ended it
        expect(runner.ended).toStrictEqual([]);
    });

    test('a command given no time ends once its guest answers nothing, and never while it answers', async () => {
        // Given - a guest that leaves two of three signs unanswered, again and again, then every one
        const technology = new Technology({ name: 'dev', running: true });
        let [asked, dead] = [0, false];
        technology.inside = async (_name, [word], signal) => {
            if (word === 'true') {
                asked += 1;
                dead ||= asked > 12;
                if (!dead && asked % 3 === 0) {
                    return { exit: 0, output: '' };
                }
            }
            await once(signal, 'abort');
            return { exit: 137, output: '' };
        };

        // When - a command that says nothing is run in it
        const run = { command: ['make'], name: 'dev' };
        const asking = { every: 2, most: 3, within: 2 };
        const ended = await said(bounded(context, onLoan(technology), run, asking));

        // Then - it lasted while the guest answered, and ended after three in a row
        expect([ended, asked]).toStrictEqual([
            'hypervisor.silent dev: its agent answered nothing for 0.012 s while make ran, which may be half done',
            15,
        ]);
    });

    test('an agent that fails each `true` at once is given the whole time its refusal says', async () => {
        // Given - a guest whose agent fails at once, and a command that says nothing
        const technology = new Technology({ name: 'dev', running: true });
        technology.inside = async (_name, [word], signal) => {
            if (word !== 'true') {
                await once(signal, 'abort');
            }
            return { exit: 1, output: '' };
        };

        // When - the command is run in it, and looked at past the three waits between the asks alone
        const run = { command: ['make'], name: 'dev' };
        const ended = said(
            bounded(context, onLoan(technology), run, { every: 5, most: 3, within: 95 }),
        );
        const early = await Promise.race([ended, Bun.sleep(150)]);

        // Then - it still ran then, and ended at the time said
        expect([early, await ended]).toStrictEqual([
            undefined,
            'hypervisor.silent dev: its agent answered nothing for 0.3 s while make ran, which may be half done',
        ]);
    });
});
