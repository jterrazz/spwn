import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { rootKept, rootRefused } from '../../../contract/errors.ts';
import type { Child } from '../../../contract/root.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { admin, command, context } from '../../__setup__/plan.ts';
import { code } from '../../__setup__/runner.adapter.ts';
import { Sudoer } from './__setup__/sudoer.ts';

const fixture = (name: string): string =>
    fileURLToPath(new URL(`__fixtures__/${name}.ts`, import.meta.url));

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

onGuest('real', () => {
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
            .hostOf(start, '/opt/spwn/ask')
            .authorize(context, [admin('say who runs it', '/usr/bin/id', '-u')]);

        // When - the plan ends
        const ended = await code(async () => {
            await authorized.end(context);
        });

        // Then - it says the rights were kept
        expect(ended).toBe(rootKept.code);
    });
});

// value: the throwaway accounts the real root tests run their plans as, all taken away when the file ends.
const accounts: Sudoer[] = [];

afterEach(settled);

afterAll(() => {
    for (const account of accounts.splice(0)) {
        account.end();
    }
});

// value: a throwaway account whose sudo asks its password, and the child of a plan compiled where it reads it.
function laid(): { readonly account: Sudoer; readonly plan: string } {
    const account = new Sudoer();
    accounts.push(account);
    account.guarded();
    return { account, plan: account.compiled(fixture('plan'), 'plan') };
}

onGuest('real root', () => {
    test('a plan of two admin steps, on a host whose sudo asks a password, asks the owner once and runs each as root', async () => {
        // Given - the child of a plan run as an account whose sudo asks its password, and a plan of two steps
        const kernel = realKernel(ending);
        const { account, plan } = laid();
        const start = startOf(kernel, account.as(plan));
        const steps = [
            admin('say who runs it', '/usr/bin/id', '-u'),
            admin('say its group', '/usr/bin/id', '-g'),
        ];

        // When - the plan is authorized, each step runs, another command is tried, and it ends
        const authorized = await createRoot(kernel)
            .hostOf(start, account.askpass)
            .authorize(context, steps);
        const first = await authorized.run(context, command('/usr/bin/id', '-u'));
        const second = await authorized.run(context, command('/usr/bin/id', '-g'));
        const other = await code(
            async () => await authorized.run(context, command('/usr/bin/id', '-n')),
        );
        await authorized.end(context);

        // Then - the owner was asked once, both steps ran as root, and the other was refused
        expect([
            account.asks(),
            first.output,
            first.exit,
            second.output,
            second.exit,
            other,
        ]).toStrictEqual([1, '0\n', 0, '0\n', 0, rootRefused.code]);
    }, 30_000);

    test('a hang-up ends the child of a plan its own way: it gives the rights back and says it was ended', async () => {
        // Given - the child of a plan that holds the rights
        const { account, plan } = laid();
        const child = Bun.spawn([...account.as(plan)], {
            detached: true,
            env: {},
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'pipe',
        });
        await child.stdin.write(
            `{"askpass":"${account.askpass}","steps":[{"does":"say who runs it","run":["/usr/bin/id","-u"]}]}\n`,
        );
        await child.stdin.flush();
        const given = await firstLine(child.stdout);

        // When - the terminal it was started from hangs up
        child.kill('SIGHUP');
        const exit = await child.exited;
        const said = await new Response(child.stderr).text();

        // Then - it ended by its own way, saying why, and not by the signal
        expect([given, exit, child.signalCode, said]).toStrictEqual([
            '{}\n',
            1,
            null,
            'error: system.interrupted: hangup\n',
        ]);
    }, 30_000);

    test('a plan ended by a signal while a step runs as root ends that step: it never does what it would have done later', async () => {
        // Given - the child of a plan that holds the rights, running a step that writes a file five seconds in
        const { account, plan } = laid();
        const late = account.compiled(fixture('late'), 'late');
        const marker = join(account.folder, 'late-marker');
        const child = Bun.spawn([...account.as(plan)], {
            detached: true,
            env: {},
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'pipe',
        });
        await child.stdin.write(
            `{"askpass":"${account.askpass}","steps":[{"does":"write late","run":["${late}","${marker}"]}]}\n`,
        );
        await child.stdin.flush();
        const given = await firstLine(child.stdout);
        await child.stdin.write(`{"run":["${late}","${marker}"]}\n`);
        await child.stdin.flush();
        await Bun.sleep(1000);
        const running = Bun.spawnSync(['/usr/bin/pgrep', '-U', '0', '-f', late]).exitCode;

        // When - the plan is terminated one second into the step, and the step's five seconds pass
        child.kill('SIGTERM');
        const exit = await child.exited;
        await Bun.sleep(5500);
        const left = Bun.spawnSync(['/usr/bin/pgrep', '-f', late]).exitCode;

        // Then - the step ran as root, the child ended its own way, the step wrote nothing, and nothing of it is left
        expect([given, running, exit, existsSync(marker), left]).toStrictEqual([
            '{}\n',
            0,
            1,
            false,
            1,
        ]);
    }, 30_000);

    test('a confirmed step that ignores SIGTERM is ended within its grace once its plan is interrupted: it writes nothing, pgrep -U 0 finds none of it, and the engine is told system.interrupted: terminated', async () => {
        // Given - the child of a plan that holds the rights, running a step that ignores SIGTERM and writes late
        const { account, plan } = laid();
        const stubborn = account.compiled(fixture('stubborn'), 'stubborn');
        const marker = join(account.folder, 'stubborn-marker');
        const child = Bun.spawn([...account.as(plan)], {
            detached: true,
            env: {},
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'pipe',
        });
        await child.stdin.write(
            `{"askpass":"${account.askpass}","steps":[{"does":"write late","run":["${stubborn}","${marker}"]}]}\n`,
        );
        await child.stdin.flush();
        const given = await firstLine(child.stdout);
        await child.stdin.write(`{"run":["${stubborn}","${marker}"]}\n`);
        await child.stdin.flush();
        await Bun.sleep(1000);

        // When - the plan is terminated one second into the step, and the step's four seconds pass
        child.kill('SIGTERM');
        const exit = await child.exited;
        const said = await new Response(child.stderr).text();
        await Bun.sleep(4000);
        const left = Bun.spawnSync(['/usr/bin/pgrep', '-U', '0', '-f', stubborn]).exitCode;

        // Then - the engine was told the plan was interrupted, the step was ended by its guard, wrote nothing, and
        // nothing of it is left as root
        expect([given, exit, said, existsSync(marker), left]).toStrictEqual([
            '{}\n',
            1,
            'error: system.interrupted: terminated\n',
            false,
            1,
        ]);
    }, 30_000);

    test('a step that leaves a process at its normal end answers with none of it left, and says how many it ended', async () => {
        // Given - the child of a plan that holds the rights, and a step that starts a stubborn process and ends at once
        const { account, plan } = laid();
        const stubborn = account.compiled(fixture('stubborn'), 'stubborn');
        const marker = join(account.folder, 'left-marker');
        const leaving = ['/bin/sh', '-c', `${stubborn} ${marker} >/dev/null 2>&1 & exit 0`];
        const child = Bun.spawn([...account.as(plan)], {
            detached: true,
            env: {},
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'pipe',
        });
        await child.stdin.write(
            `${JSON.stringify({ askpass: account.askpass, steps: [{ does: 'leave one', run: leaving }] })}\n`,
        );
        await child.stdin.flush();
        const given = await firstLine(child.stdout);

        // When - the step runs to its end, and the stubborn process's four seconds pass
        await child.stdin.write(`${JSON.stringify({ run: leaving })}\n`);
        await child.stdin.flush();
        const answer = await firstLine(child.stdout);
        await child.stdin.end();
        await child.exited;
        await Bun.sleep(4500);
        const left = Bun.spawnSync(['/usr/bin/pgrep', '-f', stubborn]).exitCode;

        // Then - the step answered with the count of what its guard ended, and nothing of it is left or wrote
        expect([given, answer, existsSync(marker), left]).toStrictEqual([
            '{}\n',
            '{"errors":"spwn-supervise: ended 1 processes the step left\\n"}\n',
            false,
            1,
        ]);
    }, 30_000);
});
