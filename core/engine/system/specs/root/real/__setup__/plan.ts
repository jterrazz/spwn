import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Command } from '../../../../contract/local.ts';
import type { Admin, Child } from '../../../../contract/root.ts';
import type { Owner } from './owner.ts';

export function command(...run: readonly string[]): Command {
    const [program = '', ...args] = run;
    return { args, program };
}

export function admin(does: string, ...run: readonly string[]): Admin {
    return { command: command(...run), does };
}

// value: the child of one plan as the shipped program runs it, the fixture compiled beside the guard.
export function planOf(owner: Owner): string {
    return owner.compiled(
        fileURLToPath(new URL('../__fixtures__/plan.ts', import.meta.url)),
        'plan',
    );
}

// value: the first line a process said on a stream, read to its new line.
export async function firstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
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
export async function saidBy(child: Child): Promise<string> {
    await child.in.close();
    const decoder = new TextDecoder();
    let said = '';
    for (let bytes = await child.out.read(); bytes !== undefined; bytes = await child.out.read()) {
        said += decoder.decode(bytes, { stream: true });
    }
    return said;
}

export type Held = {
    readonly child: Bun.Subprocess<'pipe', 'pipe', 'pipe'>;
    readonly given: string;
    readonly owner: Owner;
};

// value: the child of a plan compiled beside the guard, run as the plan's account, holding the rights for the steps
// given: what it said once asked is the first line of its output.
export async function holding(owner: Owner, steps: readonly (readonly string[])[]): Promise<Held> {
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

export async function ran(held: Held, run: readonly string[]): Promise<void> {
    await held.child.stdin.write(`${JSON.stringify({ run })}\n`);
    await held.child.stdin.flush();
}

// value: whether no process of this computer names the word in its command line.
export function gone(word: string): boolean {
    return Bun.spawnSync(['/usr/bin/pgrep', '-f', word]).exitCode === 1;
}

// value: a script that ignores SIGTERM and writes the file its one word names four seconds in, whatever it is told.
export function stubborn(owner: Owner): string {
    return owner.script('stubborn', `trap '' TERM\nsleep 4\necho written late > "$1"\n`);
}

// value: a perl step whose form given starts a descendant that ignores SIGTERM and writes late.
export function forked(owner: Owner, name: string, starts: string): string {
    return owner.script(name, `exec /usr/bin/perl -e 'use POSIX; ${starts}' "$1"\n`);
}

export const lateWrite =
    '$SIG{TERM} = "IGNORE"; sleep 4; open my $f, ">", $ARGV[0]; print $f "late"; exit 0;';

// value: what is left of a plan once it was terminated a second into a step and the step's four seconds passed: its
// exit, what it said, whether the step's file was written, and whether a process names the word that marks it.
export async function terminated(
    held: Held,
    marker: string,
    word = marker,
): Promise<readonly unknown[]> {
    await Bun.sleep(1000);
    held.child.kill('SIGTERM');
    const exit = await held.child.exited;
    const said = await new Response(held.child.stderr).text();
    await Bun.sleep(4500);
    return [held.given, exit, said, existsSync(marker), gone(word)];
}

export const interrupted = ['{}\n', 1, 'error: system.interrupted: terminated\n', false, true];
