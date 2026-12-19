import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import type { Folders } from '../installed.ts';
import { code } from '../runner.adapter.ts';
import { Owner } from './owner.ts';
import {
    admin,
    firstLine,
    forked,
    gone,
    holding,
    lateWrite,
    ran,
    saidBy,
    stubborn,
    terminated,
} from './plan.ts';

// value: the acts of the real root tests, shared by the specs of a cell on a marked Linux guest and of a contract in
// the marked macOS VM; each answers what it saw, and the spec holds it to what its system promises.

const context = background();

// value: what the child of a plan running `/usr/bin/env` said, its input closed.
export async function environmentGiven(): Promise<string> {
    const child = await startOf(realKernel(ending), ['/usr/bin/env'])(context);
    const said = await saidBy(child);
    await child.wait();
    return said;
}

// value: the process the child of a plan is, and the group it stands in, as it said them.
export async function sessionLed(): Promise<readonly [string, string]> {
    const child = await startOf(realKernel(ending), [
        '/bin/sh',
        '-c',
        String.raw`printf "%s %s\n" $$ $(/bin/ps -o pgid= -p $$)`,
    ])(context);
    const said = await saidBy(child);
    await child.wait();
    const [pid = '', group = ''] = said.trim().split(' ');
    return [pid, group];
}

// value: the code a plan ends with when its child gives the rights, then exits 3 once its input ends.
export async function endedByThree(folders: Folders): Promise<string> {
    const kernel = realKernel(ending);
    const start = startOf(kernel, [
        '/bin/sh',
        '-c',
        String.raw`read line; printf "{}\n"; cat > /dev/null; exit 3`,
    ]);
    const authorized = await createRoot(kernel)
        .hostOf(start, join(folders.folder('ask'), 'ask'))
        .authorize(context, [admin('say who runs it', '/usr/bin/id', '-u')]);
    return await code(async () => {
        await authorized.end(context);
    });
}

// value: the child of a plan that holds the rights, once the terminal it was started from hung up: what it gave, its
// exit, the signal that ended it, and what it said.
export async function hungUp(folders: Folders): Promise<readonly unknown[]> {
    const held = await holding(new Owner(folders), [['/usr/bin/id', '-u']]);
    held.child.kill('SIGHUP');
    const exit = await held.child.exited;
    const said = await new Response(held.child.stderr).text();
    return [held.given, exit, held.child.signalCode, said];
}

// value: what is left of a plan terminated one second into a step that writes a file five seconds in.
export async function terminatedLate(folders: Folders): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const late = owner.script('late', 'sleep 5\necho written late > "$1"\n');
    const marker = join(owner.folder, 'late-marker');
    const held = await holding(owner, [[late, marker]]);
    await ran(held, [late, marker]);
    return await terminated(held, marker);
}

// value: what is left of a plan terminated one second into a step that ignores SIGTERM and writes late.
export async function terminatedStubborn(folders: Folders): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const step = stubborn(owner);
    const marker = join(owner.folder, 'stubborn-marker');
    const held = await holding(owner, [[step, marker]]);
    await ran(held, [step, marker]);
    return await terminated(held, marker);
}

// value: a step that starts one stubborn process, which forks nothing so that the count of what the guard ends does not
// move with the time the guard takes to come, and ends after 0.3 s, run to its end: what the plan gave, the step's
// answer, whether the stubborn process wrote, and whether nothing of it is left.
export async function leftAtItsEnd(folders: Folders): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const marker = join(owner.folder, 'left-marker');
    const leaving = [
        '/bin/sh',
        '-c',
        `${forked(owner, 'single', lateWrite)} ${marker} >/dev/null 2>&1 & sleep 0.3; exit 0`,
    ];
    const held = await holding(owner, [leaving]);
    await ran(held, leaving);
    const answer = await firstLine(held.child.stdout);
    await held.child.stdin.end();
    await held.child.exited;
    await Bun.sleep(4500);
    return [held.given, answer, existsSync(marker), gone(marker)];
}

// value: what is left of a plan terminated one second into a perl step whose descendant, started as the form given
// says, ignores SIGTERM and writes late.
export async function terminatedForked(
    folders: Folders,
    name: string,
    starts: string,
): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const step = forked(owner, name, starts);
    const marker = join(owner.folder, `${name}-marker`);
    const held = await holding(owner, [[step, marker]]);
    await ran(held, [step, marker]);
    return await terminated(held, marker);
}

export const setsidDescendant = `if (fork == 0) { POSIX::setsid(); ${lateWrite} } sleep 60;`;
export const orphanDescendant = `if (fork == 0) { if (fork == 0) { ${lateWrite} } exit 0; } wait; sleep 60;`;

// value: a plan whose input the engine closes one second into a step that ignores SIGTERM: its exit, what it said,
// whether the step wrote, and whether nothing of it is left.
export async function pipeClosed(folders: Folders): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const step = stubborn(owner);
    const marker = join(owner.folder, 'pipe-marker');
    const held = await holding(owner, [[step, marker]]);
    await ran(held, [step, marker]);
    await Bun.sleep(1000);
    await held.child.stdin.end();
    const exit = await held.child.exited;
    const said = await new Response(held.child.stderr).text();
    await Bun.sleep(4500);
    return [exit, said, existsSync(marker), gone(marker)];
}

// value: a step that ignores SIGTERM, whose guard's sudo is told the signal given one second in: the step's answer,
// whether it wrote, and whether nothing of it is left.
export async function sudoSignalled(folders: Folders, signal: string): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const step = stubborn(owner);
    const marker = join(owner.folder, `${signal.toLowerCase()}-marker`);
    const held = await holding(owner, [[step, marker]]);
    await ran(held, [step, marker]);
    await Bun.sleep(1000);
    Bun.spawnSync([
        '/usr/bin/sudo',
        '-n',
        '/usr/bin/pkill',
        `-${signal}`,
        '-f',
        `^/usr/bin/sudo -n -- ${join(owner.folder, 'spwn-supervise')} `,
    ]);
    const answer = await firstLine(held.child.stdout);
    await held.child.stdin.end();
    await held.child.exited;
    await Bun.sleep(4500);
    return [answer, existsSync(marker), gone(marker)];
}

// value: the answer of a step that kills the guard it runs under.
export async function guardKilled(folders: Folders): Promise<string> {
    const owner = new Owner(folders);
    const step = owner.script('killer', 'kill -9 $PPID\n');
    const held = await holding(owner, [[step]]);
    await ran(held, [step]);
    const answer = await firstLine(held.child.stdout);
    await held.child.stdin.end();
    await held.child.exited;
    return answer;
}

// value: what is left of a plan terminated one second into a step that runs, as the plan's account through a login
// shell, the command given, which names the word given.
export async function terminatedAs(
    folders: Folders,
    marked: string,
    word: string,
    command: (word: string) => string,
): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const marker = join(owner.folder, `${marked}-marker`);
    const step = ['/usr/bin/su', '-l', owner.name, '-c', command(word)];
    const held = await holding(owner, [step]);
    await ran(held, step);
    return await terminated(held, marker, word);
}

// value: what is left of a plan terminated one second into a step that runs, in the user's launchd domain, the words
// given after `launchctl asuser <uid>`, which name the word given.
export async function terminatedAsUser(
    folders: Folders,
    marked: string,
    word: string,
    words: readonly string[],
): Promise<readonly unknown[]> {
    const owner = new Owner(folders);
    const marker = join(owner.folder, `${marked}-marker`);
    const step = ['/bin/launchctl', 'asuser', String(process.getuid?.() ?? 0), ...words];
    const held = await holding(owner, [step]);
    await ran(held, step);
    return await terminated(held, marker, word);
}
