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

// invariant: a case that says the environment its process runs in is run in a process of its own, the program `alone`
// (the tests name `__fixtures__/alone.ts`), started with that environment whole and nothing of this one's, so that no
// answer of the kernel there owes anything to the environment of the run that asked; a process that ends otherwise
// than with its disagreements is a disagreement.
export async function apart(
    laid: KernelCase,
    environment: Readonly<Record<string, string>>,
    alone: string,
): Promise<readonly string[]> {
    const started = Bun.spawn([process.execPath, alone, laid.path], {
        env: { ...environment },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    const [output, errors, code] = await Promise.all([
        new Response(started.stdout).text(),
        new Response(started.stderr).text(),
        started.exited,
    ]);
    const told: unknown = code === 0 ? JSON.parse(output) : undefined;
    return Array.isArray(told) && told.every((each) => typeof each === 'string')
        ? told
        : [`the case's own process ended with ${String(code)}: ${errors}`];
}
