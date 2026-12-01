export type Ran = { readonly exit: number; readonly output: string };

// value: the one program a machine that is not this one is reached by, at the one place the system keeps it.
export const ssh = '/usr/bin/ssh';

// value: what a child is started with: a folder that is not the one the engine was started in, and no variable of the
// engine's own but the two a program needs to find its own files.
export type Room = { readonly folder: string; readonly home: string };

// invariant: a child is a program named by its whole path, never a name looked for on a path, started with a cleared
// environment and a fixed folder; it is ended when the one who asked goes, and its exit is always read, so no child
// outlives the call that started it.
export async function run(
    room: Room,
    program: string,
    args: readonly string[],
    gone?: AbortSignal,
): Promise<Ran> {
    if (!program.startsWith('/')) {
        throw new Error(`a program named by no whole path: ${program}`);
    }
    const child = Bun.spawn([program, ...args], {
        cwd: room.folder,
        env: { HOME: room.home, PATH: '/usr/bin:/bin' },
        ...(gone === undefined ? {} : { signal: gone }),
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [output, exit] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    return { exit, output };
}

// value: a line asked of a machine reached by ssh: no question is ever asked of a person, and no agent or key of the
// environment is read, since there is none.
export async function reach(
    room: Room,
    machine: string,
    command: readonly string[],
    gone?: AbortSignal,
): Promise<Ran> {
    return await run(
        room,
        ssh,
        ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '--', machine, ...command],
        gone,
    );
}
