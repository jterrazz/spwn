import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { real } from '@spwn/test/cell';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { rootKept, rootRefused } from '../../../contract/errors.ts';
import type { Command } from '../../../contract/local.ts';
import type { Admin, Child } from '../../../contract/root.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import { code } from '../../__setup__/runner.adapter.ts';
import { declaredOwner, Owner } from './__setup__/owner.ts';

const mac = process.platform === 'darwin';

function command(...run: readonly string[]): Command {
    const [program = '', ...args] = run;
    return { args, program };
}

function admin(does: string, ...run: readonly string[]): Admin {
    return { command: command(...run), does };
}

// value: the child of one plan as the shipped program runs it, the fixture compiled beside the guard.
function planOf(owner: Owner): string {
    return owner.compiled(fileURLToPath(new URL('__fixtures__/plan.ts', import.meta.url)), 'plan');
}

// value: the first line a process said on a stream, read to its new line.
async function firstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let said = '';
    while (!said.includes('\n')) {
        const next = await reader.read();
        if (next.done) {
            break;
        }
        said += decoder.decode(next.value, { stream: true });
    }
    reader.releaseLock();
    return said;
}

// value: what a child of a plan said on its output, its input closed, read to its end.
async function saidBy(child: Child): Promise<string> {
    await child.in.close();
    const decoder = new TextDecoder();
    let said = '';
    for (let bytes = await child.out.read(); bytes !== undefined; bytes = await child.out.read()) {
        said += decoder.decode(bytes, { stream: true });
    }
    return said;
}

type Held = {
    readonly child: Bun.Subprocess<'pipe', 'pipe', 'pipe'>;
    readonly given: string;
    readonly owner: Owner;
};

// value: the child of a plan compiled beside the guard, run as the plan's account, holding the rights for the steps
// given: what it said once asked is the first line of its output.
async function holding(owner: Owner, steps: readonly (readonly string[])[]): Promise<Held> {
    const child = Bun.spawn([...owner.as(planOf(owner))], {
        detached: true,
        env: {},
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    const asked = steps.map((run) => ({ does: 'run it', run }));
    await child.stdin.write(`${JSON.stringify({ askpass: owner.askpass, steps: asked })}\n`);
    await child.stdin.flush();
    return { child, given: await firstLine(child.stdout), owner };
}

async function ran(held: Held, run: readonly string[]): Promise<void> {
    await held.child.stdin.write(`${JSON.stringify({ run })}\n`);
    await held.child.stdin.flush();
}

// value: whether no process of this computer names the word in its command line.
function gone(word: string): boolean {
    return Bun.spawnSync(['/usr/bin/pgrep', '-f', word]).exitCode === 1;
}

// value: a script that ignores SIGTERM and writes the file its one word names four seconds in, whatever it is told.
function stubborn(owner: Owner): string {
    return owner.script('stubborn', `trap '' TERM\nsleep 4\necho written late > "$1"\n`);
}

// value: a perl step whose descendant ignores SIGTERM and writes the file its one word names four seconds in: the
// form of perl given starts it.
function forked(owner: Owner, name: string, starts: string): string {
    return owner.script(
        name,
        `exec /usr/bin/perl -e 'use POSIX; ${starts}' "$1"\n`,
    );
}

const lateWrite = '$SIG{TERM} = "IGNORE"; sleep 4; open my $f, ">", $ARGV[0]; print $f "late"; exit 0;';

// value: what is left of a plan once it was terminated a second into a step and the step's four seconds passed: its
// exit, what it said, whether the step's file was written, and whether a process names the word that marks it.
async function terminated(held: Held, marker: string, word = marker): Promise<readonly unknown[]> {
    await Bun.sleep(1000);
    held.child.kill('SIGTERM');
    const exit = await held.child.exited;
    const said = await new Response(held.child.stderr).text();
    await Bun.sleep(4500);
    return [held.given, exit, said, existsSync(marker), gone(word)];
}

const interrupted = ['{}\n', 1, 'error: system.interrupted: terminated\n', false, true];

real.describe('real', { on: ['linux', 'macos'] }, (box) => {
    const context = background();

    test("the child of a plan is given nothing of the engine's environment, by its path from the root", async () => {
        // Given - a start of the program that says its whole environment, from a test whose own is not empty
        const start = startOf(realKernel(ending), ['/usr/bin/env']);

        // When - it is started, its input closed, and what it said read to its end
        const child = await start(context);
        const said = await saidBy(child);
        await child.wait();

        // Then - it said nothing: no variable reached it
        expect(said).toBe('');
    });

    test('the child of a plan leads a session of its own, so a group of its own and no terminal', async () => {
        // Given - a start of a shell that says its process and the group it is in
        const start = startOf(realKernel(ending), [
            '/bin/sh',
            '-c',
            String.raw`printf "%s %s\n" $$ $(/bin/ps -o pgid= -p $$)`,
        ]);

        // When - it is started and what it said read
        const child = await start(context);
        const said = await saidBy(child);
        const [pid, group] = said.trim().split(' ');
        await child.wait();

        // Then - it leads its group, which only a process that leads a session of its own does here
        expect([pid !== undefined && pid !== '', group]).toStrictEqual([true, pid]);
    });

    test('a child of a plan that exits with anything but 0 says it could not give the rights back', async () => {
        // Given - a child that gives the rights, then exits 3 once its input ends
        const kernel = realKernel(ending);
        const start = startOf(kernel, [
            '/bin/sh',
            '-c',
            String.raw`read line; printf "{}\n"; cat > /dev/null; exit 3`,
        ]);
        const authorized = await createRoot(kernel)
            .hostOf(start, join(box.folder('ask'), 'ask'))
            .authorize(context, [admin('say who runs it', '/usr/bin/id', '-u')]);

        // When - the plan ends
        const ended = await code(async () => {
            await authorized.end(context);
        });

        // Then - it says the rights were kept
        expect(ended).toBe(rootKept.code);
    });
});

real.describe(
    'real root asked',
    { as: 'root', on: ['linux'], users: [declaredOwner] },
    (box) => {
        test('a plan of two admin steps, on a host whose sudo asks a password, asks the owner once and runs each as root', async () => {
            // Given - the child of a plan run as an account whose sudo asks its password, and a plan of two steps
            const kernel = realKernel(ending);
            const owner = new Owner(box);
            const start = startOf(kernel, owner.as(planOf(owner)));
            const context = background();
            const steps = [
                admin('say who runs it', '/usr/bin/id', '-u'),
                admin('say its group', '/usr/bin/id', '-g'),
            ];

            // When - the plan is authorized, each step runs, another command is tried, and it ends
            const authorized = await createRoot(kernel)
                .hostOf(start, owner.askpass)
                .authorize(context, steps);
            const first = await authorized.run(context, command('/usr/bin/id', '-u'));
            const second = await authorized.run(context, command('/usr/bin/id', '-g'));
            const other = await code(
                async () => await authorized.run(context, command('/usr/bin/id', '-n')),
            );
            await authorized.end(context);

            // Then - the owner was asked once, both steps ran as root, and the other was refused
            expect([
                owner.asks(),
                first.output,
                first.exit,
                second.output,
                second.exit,
                other,
            ]).toStrictEqual([1, '0\n', 0, '0\n', 0, rootRefused.code]);
        }, 30_000);
    },
);

real.describe(
    'real root',
    { as: 'root', on: ['linux', 'macos'], users: [declaredOwner] },
    (box) => {
        test('a hang-up ends the child of a plan its own way: it gives the rights back and says it was ended', async () => {
            // Given - the child of a plan that holds the rights
            const held = await holding(new Owner(box), [['/usr/bin/id', '-u']]);

            // When - the terminal it was started from hangs up
            held.child.kill('SIGHUP');
            const exit = await held.child.exited;
            const said = await new Response(held.child.stderr).text();

            // Then - it ended by its own way, saying why, and not by the signal
            expect([held.given, exit, held.child.signalCode, said]).toStrictEqual([
                '{}\n',
                1,
                null,
                'error: system.interrupted: hangup\n',
            ]);
        }, 30_000);

        test('a plan ended by a signal while a step runs as root ends that step: it never does what it would have done later', async () => {
            // Given - the child of a plan that holds the rights, running a step that writes a file five seconds in
            const owner = new Owner(box);
            const late = owner.script('late', 'sleep 5\necho written late > "$1"\n');
            const marker = join(owner.folder, 'late-marker');
            const held = await holding(owner, [[late, marker]]);
            await ran(held, [late, marker]);

            // When - the plan is terminated one second into the step, and the step's five seconds pass
            const left = await terminated(held, marker);

            // Then - the child ended its own way, the step wrote nothing, and nothing of it is left
            expect(left).toStrictEqual(interrupted);
        }, 30_000);

        test('a confirmed step that ignores SIGTERM is ended within its grace once its plan is interrupted: it writes nothing, pgrep -U 0 finds none of it, and the engine is told system.interrupted: terminated', async () => {
            // Given - the child of a plan that holds the rights, running a step that ignores SIGTERM and writes late
            const owner = new Owner(box);
            const step = stubborn(owner);
            const marker = join(owner.folder, 'stubborn-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - the plan is terminated one second into the step, and the step's four seconds pass
            const left = await terminated(held, marker);

            // Then - the engine was told the plan was interrupted, and the guard ended the step: it wrote and left nothing
            expect(left).toStrictEqual(interrupted);
        }, 30_000);

        test('a step that leaves a process at its normal end answers with none of it left, and says how many it ended', async () => {
            // Given - the child of a plan that holds the rights, and a step that starts a stubborn process and ends at once
            const owner = new Owner(box);
            const marker = join(owner.folder, 'left-marker');
            const leaving = ['/bin/sh', '-c', `${stubborn(owner)} ${marker} >/dev/null 2>&1 & exit 0`];
            const held = await holding(owner, [leaving]);

            // When - the step runs to its end, and the stubborn process's four seconds pass
            await ran(held, leaving);
            const answer = await firstLine(held.child.stdout);
            held.child.stdin.end();
            await held.child.exited;
            await Bun.sleep(4500);

            // Then - the step answered with the count of what its guard ended, and nothing of it is left or wrote
            expect([held.given, answer, existsSync(marker), gone(marker)]).toStrictEqual([
                '{}\n',
                '{"errors":"spwn-supervise: ended 1 processes the step left\\n"}\n',
                false,
                true,
            ]);
        }, 30_000);

        test("a step's grandchild that called setsid and ignores SIGTERM is ended with its plan", async () => {
            // Given - a step whose child leaves its session and ignores SIGTERM, while the step waits
            const owner = new Owner(box);
            const step = forked(owner, 'setsid', `if (fork == 0) { POSIX::setsid(); ${lateWrite} } sleep 60;`);
            const marker = join(owner.folder, 'setsid-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - the plan is terminated one second into the step, and the four seconds pass
            const left = await terminated(held, marker);

            // Then - nothing of the step is left, the descendant that left the session included
            expect(left).toStrictEqual(interrupted);
        }, 30_000);

        test('a double-forked descendant whose parent exited is ended with its plan', async () => {
            // Given - a step whose grandchild ignores SIGTERM and whose child exited at once, while the step waits
            const owner = new Owner(box);
            const step = forked(
                owner,
                'orphan',
                `if (fork == 0) { if (fork == 0) { ${lateWrite} } exit 0; } wait; sleep 60;`,
            );
            const marker = join(owner.folder, 'orphan-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - the plan is terminated one second into the step, and the four seconds pass
            const left = await terminated(held, marker);

            // Then - nothing of the step is left, the orphan included
            expect(left).toStrictEqual(interrupted);
        }, 30_000);

        test('the engine closing the pipe mid-step interrupts the plan with hangup, and ends the step', async () => {
            // Given - the child of a plan running a step that ignores SIGTERM
            const owner = new Owner(box);
            const step = stubborn(owner);
            const marker = join(owner.folder, 'pipe-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - the engine's end of the input closes one second into the step, and the four seconds pass
            await Bun.sleep(1000);
            held.child.stdin.end();
            const exit = await held.child.exited;
            const said = await new Response(held.child.stderr).text();
            await Bun.sleep(4500);

            // Then - the plan was interrupted as a hang-up, and the step wrote and left nothing
            expect([exit, said, existsSync(marker), gone(marker)]).toStrictEqual([
                1,
                'error: system.interrupted: hangup\n',
                false,
                true,
            ]);
        }, 30_000);

        test('sudo killed under the guard: the guard still ends the step, and the step is answered unsupervised', async () => {
            // Given - the child of a plan running a step that ignores SIGTERM
            const owner = new Owner(box);
            const step = stubborn(owner);
            const marker = join(owner.folder, 'sudo-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - the sudo that runs the guard is killed one second into the step, and the four seconds pass
            await Bun.sleep(1000);
            Bun.spawnSync([
                '/usr/bin/sudo',
                '-n',
                '/usr/bin/pkill',
                '-KILL',
                '-f',
                `^/usr/bin/sudo -n -- ${join(owner.folder, 'spwn-supervise')} `,
            ]);
            const answer = await firstLine(held.child.stdout);
            held.child.stdin.end();
            await held.child.exited;
            await Bun.sleep(4500);

            // Then - the step is answered as one whose guard may not have swept, and still nothing of it is left
            expect([answer, existsSync(marker), gone(marker)]).toStrictEqual([
                '{"exit":137,"unsupervised":true}\n',
                false,
                true,
            ]);
        }, 30_000);

        test('a step that kills its guard is answered unsupervised', async () => {
            // Given - the child of a plan, and a step that kills the guard it runs under
            const owner = new Owner(box);
            const step = owner.script('killer', 'kill -9 $PPID\n');
            const held = await holding(owner, [[step]]);

            // When - the step runs
            await ran(held, [step]);
            const answer = await firstLine(held.child.stdout);
            held.child.stdin.end();
            await held.child.exited;

            // Then - its answer says its processes may remain
            expect(answer).toBe('{"exit":137,"unsupervised":true}\n');
        }, 30_000);

        test('SIGUSR1 to the sudo of a step is an interrupt: the guard ends the step and exits 128 plus the signal', async () => {
            // Given - the child of a plan running a step that ignores SIGTERM
            const owner = new Owner(box);
            const step = stubborn(owner);
            const marker = join(owner.folder, 'usr1-marker');
            const held = await holding(owner, [[step, marker]]);
            await ran(held, [step, marker]);

            // When - sudo is told SIGUSR1 one second into the step, which it hands its command, and four seconds pass
            await Bun.sleep(1000);
            Bun.spawnSync([
                '/usr/bin/sudo',
                '-n',
                '/usr/bin/pkill',
                '-USR1',
                '-f',
                `^/usr/bin/sudo -n -- ${join(owner.folder, 'spwn-supervise')} `,
            ]);
            const answer = await firstLine(held.child.stdout);
            held.child.stdin.end();
            await held.child.exited;
            await Bun.sleep(4500);

            // Then - the step ended as the guard was told, and nothing of it wrote or is left
            expect([answer, existsSync(marker), gone(marker)]).toStrictEqual([
                `{"exit":${String(128 + (mac ? 30 : 10))}}\n`,
                false,
                true,
            ]);
        }, 30_000);

        test('a step that runs a command as another account by su -l is ended with its plan', async () => {
            // Given - a step that runs a long command as the plan's account through a login shell
            const owner = new Owner(box);
            const marker = join(owner.folder, 'su-marker');
            const word = 'sleep 61.7';
            const step = ['/usr/bin/su', '-l', owner.name, '-c', `/bin/${word}`];
            const held = await holding(owner, [step]);
            await ran(held, step);

            // When - the plan is terminated one second into the step
            const left = await terminated(held, marker, word);

            // Then - nothing that names the step is left, what su started included
            expect(left).toStrictEqual(interrupted);
        }, 30_000);
    },
);

real.describe('real root on macOS', { on: ['macos'] }, (box) => {
    test('a step that runs a command in the user domain by launchctl asuser is ended with its plan', async () => {
        // Given - a step that runs a long command as the plan's account in its launchd domain
        const owner = new Owner(box);
        const marker = join(owner.folder, 'asuser-marker');
        const word = 'sleep 62.3';
        const uid = String(process.getuid?.() ?? 0);
        const step = ['/bin/launchctl', 'asuser', uid, '/bin/sleep', '62.3'];
        const held = await holding(owner, [step]);
        await ran(held, step);

        // When - the plan is terminated one second into the step
        const left = await terminated(held, marker, word);

        // Then - nothing that names the step is left, what launchctl started included
        expect(left).toStrictEqual(interrupted);
    }, 30_000);
});
