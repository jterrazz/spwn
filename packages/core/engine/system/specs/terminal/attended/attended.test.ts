import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { install, Places } from '../../../__tests__/environment/installed.ts';
import { context } from '../../../__tests__/environment/plan.ts';
import { code } from '../../../__tests__/environment/runner.adapter.ts';
import { realKernel, terminal } from '../../../composition.ts';
import { interrupted, noProgram } from '../../../contract/errors.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/support/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const fixture = fileURLToPath(new URL('__fixtures__/attend.ts', import.meta.url));
const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

function place(): string {
    return places.place();
}

// value: the process group a process runs in, as the system's list of processes says it.
async function groupOf(pid: number): Promise<string> {
    const listed = Bun.spawn(['ps', '-o', 'pgid=', '-p', String(pid)], { stdout: 'pipe' });
    const said = await new Response(listed.stdout).text();
    return said.trim();
}

onGuest('attended', () => {
    test('testAProgramAtTheTerminalTakesItsStreamsAndAnswersItsStatus', async () => {
        // Given - an editor that says what is typed, its word and its group, then exits 3, at a terminal of files
        const at = place();
        install(
            join(at, 'bin', 'editor'),
            `#!/bin/sh\nread typed\nprintf '%s %s' "$typed" "$1"\nprintf '%s' "$(ps -o pgid= -p $$ | tr -d ' ')" >&2\nexit 3\n`,
        );
        writeFileSync(join(at, 'in'), 'macbook\n');
        const command = {
            args: ['preferences.yaml'],
            env: [`PATH=${join(at, 'bin')}:/bin:/usr/bin`],
            program: 'editor',
        };

        // When - the program runs the editor at its terminal
        const ran = Bun.spawn(
            [process.execPath, fixture, join(at, 'answered'), JSON.stringify(command)],
            {
                stderr: Bun.file(join(at, 'err')),
                stdin: Bun.file(join(at, 'in')),
                stdout: Bun.file(join(at, 'out')),
            },
        );
        await ran.exited;
        const said = (name: string): string => readFileSync(join(at, name), 'utf8');

        // Then - the editor read and said on the program's streams, ran in its group, and its status is the answer
        expect([said('answered'), said('out'), said('err')]).toStrictEqual([
            '{"exit":3}',
            'macbook preferences.yaml',
            await groupOf(process.pid),
        ]);
    });

    test('testAProgramAtTheTerminalIsFoundOnItsOwnPathAlone', async () => {
        // Given - a bare name the engine's own path has, and a path of the command that holds nothing
        const attended = terminal(realKernel(ending));
        const command = { env: [`PATH=${place()}`], program: 'sh' };

        // When - it is run at the terminal
        const told = await code(async () => await attended.attend(context, command));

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
        const killed = await code(
            async () => await attended.attend(context, { program: join(at, 'killed') }),
        );
        const unstarted = await code(
            async () => await attended.attend(ended, { program: join(at, 'touches') }),
        );

        // Then - both are interruptions, and the second never ran
        expect([killed, unstarted, existsSync(join(at, 'ran'))]).toStrictEqual([
            interrupted.code,
            interrupted.code,
            false,
        ]);
    });
});
