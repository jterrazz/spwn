import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoot, realKernel, startOf } from '../../../composition.ts';
import { rootRefused } from '../../../contract/errors.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { Places } from '../../__setup__/installed.ts';
import { admin, command, context } from '../../__setup__/plan.ts';
import { code } from '../../__setup__/runner.adapter.ts';

const fixture = fileURLToPath(new URL('__fixtures__/plan.ts', import.meta.url));
const places = new Places();

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: a folder of the test's own, and in it the program sudo would ask the owner through, which keeps a file when it
// is asked and gives no password.
function askpassIn(): { readonly asked: string; readonly askpass: string } {
    const place = places.place();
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
        const other = await code(
            async () => await authorized.run(context, command('/usr/bin/id', '-g')),
        );
        await authorized.end(context);

        // Then - the step ran as root, the other was refused, and the owner was never asked
        expect([ran.output, ran.exit, other, existsSync(asked)]).toStrictEqual([
            '0\n',
            0,
            rootRefused.code,
            false,
        ]);
    });

    test("the child of a plan is given nothing of the engine's environment, by its path from the root", async () => {
        // Given - a start of the program that says its whole environment, from a test whose own is not empty
        const start = startOf(realKernel(ending), ['/usr/bin/env']);

        // When - it is started, its input closed, and what it said read to its end
        const child = await start(context);
        await child.in.close();
        const decoder = new TextDecoder();
        let said = '';
        for (
            let bytes = await child.out.read();
            bytes !== undefined;
            bytes = await child.out.read()
        ) {
            said += decoder.decode(bytes, { stream: true });
        }
        await child.wait();

        // Then - it said nothing: no variable reached it
        expect(said).toBe('');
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
