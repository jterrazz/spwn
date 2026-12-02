import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { realKernel, terminal } from '../../../composition.ts';
import { interrupted, noProgram } from '../../../contract/errors.ts';
import { onGuest } from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import { install } from '../../system/__setup__/installed.ts';
import { code } from '../../__setup__/recorded.ts';
import { context } from '../../root/__setup__/plan.ts';

const fixture = join(import.meta.dir, '__fixtures__', 'attend.ts');
const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

function place(): string {
    const at = realpathSync(mkdtempSync(join(tmpdir(), 'spwn-attended-')));
    made.push(at);
    return at;
}

// value: the process group a process runs in, as the system's list of processes says it.
async function groupOf(pid: number): Promise<string> {
    const said = Bun.spawn(['ps', '-o', 'pgid=', '-p', String(pid)], { stdout: 'pipe' });
    return (await new Response(said.stdout).text()).trim();
}

onGuest('attended', () => {
    test('testAProgramAtTheTerminalTakesItsStreamsAndAnswersItsStatus', async () => {
        // Given - an editor that reads what is typed, says it with its word, says its group on its errors and exits 3,
        // and a program whose three streams are files, as a terminal of the test's own
        const at = place();
        install(
            join(at, 'bin', 'editor'),
            `#!/bin/sh\nread typed\nprintf '%s %s' "$typed" "$1"\nprintf '%s' "$(ps -o pgid= -p $$ | tr -d ' ')" >&2\nexit 3\n`,
        );
        writeFileSync(join(at, 'in'), 'macbook\n');
        const command = { args: ['preferences.yaml'], env: [`PATH=${join(at, 'bin')}:/bin:/usr/bin`], program: 'editor' };

        // When - the program runs the editor at its terminal
        const ran = Bun.spawn([process.execPath, fixture, join(at, 'answered'), JSON.stringify(command)], {
            stderr: Bun.file(join(at, 'err')),
            stdin: Bun.file(join(at, 'in')),
            stdout: Bun.file(join(at, 'out')),
        });
        await ran.exited;

        // Then - the editor read and said on the program's streams, ran in its group, and its status is the answer
        expect(JSON.parse(readFileSync(join(at, 'answered'), 'utf8'))).toStrictEqual({ exit: 3 });
        expect(readFileSync(join(at, 'out'), 'utf8')).toBe('macbook preferences.yaml');
        expect(readFileSync(join(at, 'err'), 'utf8')).toBe(await groupOf(process.pid));
    });

    test('testAProgramAtTheTerminalIsFoundOnItsOwnPathAlone', async () => {
        // Given - a bare name the engine's own path has, and a path of the command that holds nothing
        // When - it is run at the terminal
        const told = await code(
            async () => await terminal(realKernel(ending)).attend(context, { env: [`PATH=${place()}`], program: 'sh' }),
        );

        // Then - it is no program
        expect(told).toBe(noProgram.code);
    });

    test('testAProgramAtTheTerminalEndedBySignalIsAnError', async () => {
        // Given - a program that ends itself by a signal, and one that leaves a file, with a context already ended
        const at = place();
        install(join(at, 'killed'), '#!/bin/sh\nkill -TERM $$\n');
        install(join(at, 'touches'), `#!/bin/sh\n: > '${join(at, 'ran')}'\n`);
        const attended = terminal(realKernel(ending));
        const [ended, cancel] = withCancel(context);
        cancel();

        // When - the first runs, and the second in the ended context
        const killed = await code(async () => await attended.attend(context, { program: join(at, 'killed') }));
        const unstarted = await code(async () => await attended.attend(ended, { program: join(at, 'touches') }));

        // Then - both are interruptions, and the second never ran
        expect([killed, unstarted, existsSync(join(at, 'ran'))]).toStrictEqual([
            interrupted.code,
            interrupted.code,
            false,
        ]);
    });
});
