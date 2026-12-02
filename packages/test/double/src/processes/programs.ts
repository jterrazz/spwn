// value: what a modelled program is handed for one run: its words, its environment, the folder it runs in from the
// root; its input, read to its end; its output; and a sleep on the machine's clock.
export interface Running {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder: string | undefined;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly say: (bytes: string | Uint8Array) => Promise<void>;
    readonly sleep: (seconds: number) => Promise<void>;
}

// value: a start a kernel case hands a program, exactly: its words, its environment, whether it is given a folder,
// whether it starts in a session of its own, and each input it may be written whole.
export interface Handed {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder: boolean;
    readonly inputs: readonly string[];
    readonly session: boolean;
}

// value: a program the machine has at a path from the root: how it runs and answers its exit code, and the starts the
// kernel cases hand it.
export interface Modelled {
    readonly handed: readonly Handed[];
    readonly run: (running: Running) => Promise<number>;
}

// value: `cat`: it says back what reaches its input, as it comes, and ends with it.
async function cat(running: Running): Promise<number> {
    for (let chunk = await running.read(); chunk !== undefined; chunk = await running.read()) {
        await running.say(chunk);
    }
    return 0;
}

// value: `sleep 30`, on the machine's clock.
async function sleep(running: Running): Promise<number> {
    await running.sleep(30);
    return 0;
}

// value: `pwd -P` in the folder it was given: that folder, its links resolved.
async function pwd(running: Running): Promise<number> {
    await running.say(`${running.folder ?? ''}\n`);
    return 0;
}

// value: `env`: each variable of its environment on a line, in the order it was handed.
async function env(running: Running): Promise<number> {
    await running.say(
        Object.entries(running.environment)
            .map(([name, value]) => `${name}=${value}\n`)
            .join(''),
    );
    return 0;
}

// invariant: the emulated kernel runs no shell (PLAN-TS amendment 63): a program is modelled only on the starts the
// kernel cases hand it, each taken from `packages/test/systems/kernel/cases` word for word (spawn/a-program-copies-what-reaches-
// its-input-to-its-output, kill/a-terminate-ends-*, getpgid/*, kill/*, spawn/a-program-runs-in-the-folder-it-is-given,
// spawn/a-program-is-given-its-environment-whole), in the session the case says, outside one when it says none; anything
// else is refused.
export const modelled: ReadonlyMap<string, Modelled> = new Map([
    [
        '/bin/cat',
        {
            handed: [
                {
                    args: [],
                    environment: {},
                    folder: false,
                    inputs: ['a line\nanother\n'],
                    session: false,
                },
                { args: [], environment: {}, folder: false, inputs: [], session: true },
            ],
            run: cat,
        },
    ],
    [
        '/bin/pwd',
        {
            handed: [{ args: ['-P'], environment: {}, folder: true, inputs: [''], session: false }],
            run: pwd,
        },
    ],
    [
        '/bin/sleep',
        {
            handed: [
                { args: ['30'], environment: {}, folder: false, inputs: [], session: false },
                { args: ['30'], environment: {}, folder: false, inputs: [], session: true },
            ],
            run: sleep,
        },
    ],
    [
        '/usr/bin/env',
        {
            handed: [
                { args: [], environment: { A: '1' }, folder: false, inputs: [''], session: false },
            ],
            run: env,
        },
    ],
]);
