import { realKernel } from '@spwn/core/engine/system';
import type { KernelCase } from '@spwn/specs/systems/kernel';

// value: the name and the home the system's list of users holds for this user, read by a shell handed no environment,
// as the words `$name` and `$home` of a case's answers.
export function listed(): Readonly<Record<string, string>> {
    const told = Bun.spawnSync(
        ['/bin/sh', '-c', 'name=$(/usr/bin/id -un); eval "echo $name ~$name"'],
        { env: {} },
    );
    const [name = '', home = ''] = told.stdout.toString().trim().split(' ');
    return { $home: home, $name: name };
}

const ending = (code: number): never => {
    throw new Error(`a case run apart asked the process to end with ${String(code)}`);
};

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    const chunks: Uint8Array[] = [];
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

// invariant: a case that says the environment its process runs in is run in a process of its own, the program `alone`
// (the tests name `__fixtures__/alone.ts`), started by the real kernel with that environment whole and nothing of this
// one's, so that no answer of the kernel there owes anything to the environment of the run that asked; a process that
// ends otherwise than with its disagreements is a disagreement.
export async function apart(
    laid: KernelCase,
    environment: Readonly<Record<string, string>>,
    alone: string,
): Promise<readonly string[]> {
    const kernel = realKernel(ending);
    const started = await kernel.spawn({
        args: [alone, laid.path],
        environment: { ...environment },
        program: process.execPath,
        session: false,
        streams: 'piped',
    });
    if (!('value' in started)) {
        return [`the case's own process was not started: ${kernel.named(started.errno)}`];
    }
    const child = started.value;
    await child.end();
    const [output, errors, exit] = await Promise.all([
        drained(child.output),
        drained(child.errors),
        child.exited,
    ]);
    const code = 'code' in exit ? exit.code : exit.signal;
    const told: unknown = code === 0 ? JSON.parse(output) : undefined;
    return Array.isArray(told) && told.every((each) => typeof each === 'string')
        ? told
        : [`the case's own process ended with ${String(code)}: ${errors}`];
}
