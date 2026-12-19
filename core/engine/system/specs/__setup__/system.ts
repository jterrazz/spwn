import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../kernel/confirmation/context.ts';
import { realKernel } from '../../composition.ts';
import type { Answer } from '../../contract/kernel.ts';
import type { Command, Ran, Runner } from '../../contract/local.ts';
import { kernelDoor } from '../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import { ending } from '../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    code,
    context,
    inPlaces,
    install,
    installed,
    pipes,
    realSystem,
    suite,
} from './installed.ts';
import type { Folders, Places } from './installed.ts';

// value: the acts the system brick's tests run on the real kernel, shared by the specs of a cell on a marked Linux
// guest and of a contract in the marked macOS VM; each takes the folders its chain hands and answers what it saw.

const mebibyte = 1_048_576;

// value: a program that says 60 MiB run under a bound of 64 MiB: the length kept, and whether the engine grew by
// less than twice what was said.
export async function saidNearItsSize(folders: Folders): Promise<readonly [number, boolean]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        install(
            join(place, 'says'),
            `#!/bin/sh\nhead -c ${String(60 * mebibyte)} /dev/zero | tr '\\0' a\n`,
        );
        Bun.gc(true);
        const before = process.memoryUsage().rss;
        const ran = await realSystem().programs.run(context, {
            most: 64 * mebibyte,
            program: join(place, 'says'),
        });
        const grown = (process.memoryUsage().rss - before) / mebibyte;
        return [ran.output.length, grown < 120] as const;
    });
}

// value: a program that says a percent, then waits up to 10 s for a file its hearer makes once it heard that percent,
// and says a second one when the file came, `late` when it did not: what its hearer was told, and what it answered.
export async function heardAsItSaid(folders: Folders): Promise<readonly [string, string]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        const mark = join(place, 'heard');
        install(
            join(place, 'pulls'),
            `#!/bin/sh\nprintf '1%%\\n'\ni=0\nwhile [ ! -e "$1" ] && [ "$i" -lt 100 ]; do sleep 0.1; i=$((i + 1)); done\nif [ -e "$1" ]; then printf '2%%\\n'; else printf 'late\\n'; fi\n`,
        );
        const heard: string[] = [];
        const ran = await realSystem().programs.run(context, {
            args: [mark],
            heard: (said) => {
                heard.push(said);
                if (said.includes('1%')) {
                    writeFileSync(mark, '', { mode: 0o600 });
                }
            },
            program: join(place, 'pulls'),
        });
        return [heard.join(''), ran.output] as const;
    });
}

// value: a child a program starts, and the pipes the test reads it by: `life` is held open by the child alone, so its
// reader ends when everything the child started is gone; `ready` orders the program after the child, and `armed`
// tells the test the child holds `life`.
function lineageIn(
    places: Places,
    place: string,
): {
    readonly armed: () => Promise<number>;
    readonly gone: () => Promise<number>;
    readonly program: (child: string, parent: string) => string;
} {
    const life = join(place, 'life');
    const ready = join(place, 'ready');
    const armed = join(place, 'armed');
    pipes(life, ready, armed);
    const reader = places.reader(life);
    const arming = places.reader(armed);
    return {
        armed: async () => await arming.exited,
        gone: async () => await reader.exited,
        program: (child, parent) =>
            `#!/bin/sh\n( exec 3> '${life}'; echo > '${ready}'; ${child} ) &\nread _ < '${ready}'\necho > '${armed}'\n${parent}`,
    };
}

// value: a program that tries the terminal, says its number and waits for a word: its answer, and the session its
// number leads, read while it waited.
export async function askedNoTerminal(
    folders: Folders,
): Promise<readonly [Ran, Answer<number>, number]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        const [told, release] = [join(place, 'told'), join(place, 'go')];
        pipes(told, release);
        install(
            join(place, 'asks'),
            `#!/bin/sh\nif (exec 3</dev/tty) 2>/dev/null; then printf 'a terminal'; fi\nprintf '%s' "$$" > '${told}'\nread _ < '${release}'\n`,
        );
        const { door, state } = await kernelDoor(realKernel(ending), folders.folder);
        places.adopt(state);
        const running = realSystem().programs.run(context, { program: join(place, 'asks') });
        const said = Bun.spawn(['cat', told], { stdout: 'pipe' });
        const pid = Number(await new Response(said.stdout).text());
        const session = await door.getsid(pid);
        await Bun.spawn(['/bin/sh', '-c', 'echo > "$1"', 'sh', release]).exited;
        return [await running, session, pid] as const;
    });
}

// value: a program that leaves a child running: what it said, and how the child's pipe ended.
export async function leftRunning(folders: Folders): Promise<readonly [string, number]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(join(place, 'lingers'), lineage.program('while :; do :; done', 'printf started\n'));
        const ran = await realSystem().programs.run(context, { program: join(place, 'lingers') });
        return [ran.output, await lineage.gone()] as const;
    });
}

// value: a program and its child that never end, run in a context cancelled once both run: the code it was told,
// and how the child's pipe ended.
export async function cancelledWhileArmed(folders: Folders): Promise<readonly [string, number]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(
            join(place, 'waits'),
            lineage.program('while :; do :; done', 'while :; do :; done\n'),
        );
        const [ended, cancel] = withCancel(background());
        const running = code(
            async () => await realSystem().programs.run(ended, { program: join(place, 'waits') }),
        );
        await lineage.armed();
        cancel();
        const told = await running;
        return [told, await lineage.gone()] as const;
    });
}

// value: a program that exits at once, leaving a child that floods its pipes, run under a bound: the code it was
// told, and how the child's pipe ended.
export async function floodedPastBound(folders: Folders): Promise<readonly [string, number]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(
            join(place, 'holds'),
            lineage.program("while :; do printf 'held held held '; done", 'exit 0\n'),
        );
        const told = await code(
            async () =>
                await realSystem().programs.run(context, {
                    most: 4096,
                    program: join(place, 'holds'),
                }),
        );
        return [told, await lineage.gone()] as const;
    });
}

// value: a program that opens /dev/stderr by its name: what it said of the opening, and whether its errors hold
// what it wrote there.
export async function namedStderr(folders: Folders): Promise<readonly [string, boolean]> {
    return await inPlaces(folders, async (places) => {
        const place = places.place();
        install(
            join(place, 'names'),
            '#!/bin/sh\nif echo x > /dev/stderr; then printf opened; else printf refused; fi\n',
        );
        const ran = await realSystem().programs.run(context, { program: join(place, 'names') });
        return [ran.output, ran.errors.includes('x\n')] as const;
    });
}

// invariant: every runner that stands for a computer passes the runner suite, under the title it is held to, as the
// Go's `contracttest.Runner` holds the door and the fake. The suite's programs are shell scripts and the emulated
// kernel runs no shell (PLAN-TS amendment 63), so the fake's twin runs over the real kernel alone, in a cell or a
// contract, until an emulated computer runs them again.
export const computers = [
    'testTheDoorRunsAProgramAsTheContractSays',
    'testTheFakeRunsAsTheComputerDoes',
] as const;

// value: the door over the real kernel, the suite's programs laid in a folder of the chain's own, and the folder.
export async function onTheRealKernel<Value>(
    folders: Folders,
    act: (place: string, runner: Runner) => Promise<Value>,
): Promise<Value> {
    return await inPlaces(
        folders,
        async (places) => await act(installed(places, suite), realSystem().programs),
    );
}

// value: a command run on the path of the suite's two folders, added to the environment it is given.
export async function suiteRun(folders: Folders, command: Command): Promise<Ran> {
    return await onTheRealKernel(
        folders,
        async (place, runner) =>
            await runner.run(context, {
                ...command,
                env: [...(command.env ?? []), `PATH=${place}/first:${place}/second`],
            }),
    );
}
