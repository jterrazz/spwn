import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { rootRefused } from '../../../contract/errors.ts';
import { onGuest } from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import { code } from '../../__setup__/recorded.ts';
import { admin, command, context } from '../__setup__/plan.ts';

const fixture = join(import.meta.dir, '__fixtures__', 'plan.ts');
const made: string[] = [];

afterEach(() => {
    for (const place of made.splice(0)) {
        rmSync(place, { force: true, recursive: true });
    }
});

// value: a folder of the test's own, and in it the program sudo would ask the owner through, which keeps a file when it
// is asked and gives no password.
function askpassIn(): { readonly asked: string; readonly askpass: string } {
    const place = realpathSync(mkdtempSync(join(tmpdir(), 'spwn-root-')));
    made.push(place);
    const asked = join(place, 'asked');
    const askpass = join(place, 'askpass');
    writeFileSync(askpass, `#!/bin/sh\n: > '${asked}'\nexit 1\n`, { mode: 0o755 });
    return { asked, askpass };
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

onGuest('real', () => {
    test('the child of a plan is a program of its own: it asks sudo once, runs its step as root, and runs nothing else', async () => {
        // Given - a throwaway guest whose sudo gives the rights asking nothing, and a plan whose step says who runs it
        const kernel = realKernel(ending);
        const { asked, askpass } = askpassIn();
        const start = startOf(kernel, [process.execPath, fixture]);

        // When - the plan is authorized in a child of its own, its step runs, another command is tried, and it ends
        const authorized = await createRoot(kernel)
            .hostOf(start, askpass)
            .authorize(context, [admin('say who runs it', '/usr/bin/id', '-u')]);
        const ran = await authorized.run(context, command('/usr/bin/id', '-u'));
        const other = await code(async () => await authorized.run(context, command('/usr/bin/id', '-g')));
        await authorized.end(context);

        // Then - the step ran as root, the other was refused, and the owner was never asked
        expect([ran.output, ran.exit, other, existsSync(asked)]).toStrictEqual(['0\n', 0, rootRefused.code, false]);
    });

    test('a hang-up ends the child of a plan its own way: it gives the rights back and says it was ended', async () => {
        // Given - the child of a plan that holds the rights
        const { askpass } = askpassIn();
        const child = Bun.spawn([process.execPath, fixture], {
            env: {},
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'pipe',
        });
        await child.stdin.write(
            `{"askpass":"${askpass}","steps":[{"does":"say who runs it","run":["/usr/bin/id","-u"]}]}\n`,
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
    });
});
