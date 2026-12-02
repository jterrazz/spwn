import { unproven } from './table.ts';

// value: what a modelled program is handed for one run: its words, its environment, the folder it runs in from the
// root, its number and its group's; its input, read to its end; its two streams; a sleep on the machine's clock; and
// the start of another program in its group, handed its streams, which it may wait for.
export interface Running {
    readonly args: readonly string[];
    readonly complain: (text: string) => Promise<void>;
    readonly environment: Readonly<Record<string, string>>;
    readonly folder: string | undefined;
    readonly pgid: number;
    readonly pid: number;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly say: (bytes: string | Uint8Array) => Promise<void>;
    readonly sleep: (seconds: number) => Promise<void>;
    readonly start: (program: string, args: readonly string[]) => Promise<number>;
}

// value: a program the machine has at a path from the root: it runs and answers its exit code.
export type Modelled = (running: Running) => Promise<number>;

const decoder = new TextDecoder();

// value: `cat` with no word: it says back what reaches its input, as it comes, and ends with it.
async function cat(running: Running): Promise<number> {
    if (running.args.length > 0) {
        unproven(`cat ${running.args.join(' ')}`);
    }
    for (let chunk = await running.read(); chunk !== undefined; chunk = await running.read()) {
        await running.say(chunk);
    }
    return 0;
}

// value: `sleep` of a whole number of seconds, on the machine's clock.
async function sleep(running: Running): Promise<number> {
    const [seconds, ...rest] = running.args;
    if (seconds === undefined || rest.length > 0 || !/^\d+$/u.test(seconds)) {
        unproven(`sleep ${running.args.join(' ')}`);
    }
    await running.sleep(Number(seconds));
    return 0;
}

// value: `pwd -P` in a folder it was given: that folder, its links resolved.
async function pwd(running: Running): Promise<number> {
    if (running.args.join(' ') !== '-P' || running.folder === undefined) {
        unproven(`pwd ${running.args.join(' ')} in the folder its starter stands in`);
    }
    await running.say(`${running.folder}\n`);
    return 0;
}

// value: `env` with no word: each variable of its environment on a line, in the order it was handed.
async function env(running: Running): Promise<number> {
    if (running.args.length > 0) {
        unproven(`env ${running.args.join(' ')}`);
    }
    await running.say(
        Object.entries(running.environment)
            .map(([name, value]) => `${name}=${value}\n`)
            .join(''),
    );
    return 0;
}

// value: the first line of an input, without its end of line, read to it or to the input's end.
async function line(running: Running): Promise<string> {
    let read = '';
    for (let chunk = await running.read(); chunk !== undefined; chunk = await running.read()) {
        read += decoder.decode(chunk);
        const at = read.indexOf('\n');
        if (at !== -1) {
            return read.slice(0, at);
        }
    }
    return read;
}

// value: the scripts `sh -c` runs that a kernel case proves, each by its text whole.
const scripts: Readonly<Record<string, Modelled>> = {
    'read line; echo "got $line"; echo said >&2; exit 3': async (running) => {
        const read = await line(running);
        await running.say(`got ${read}\n`);
        await running.complain('said\n');
        return 3;
    },
    'sleep 30 & sleep 30': async (running) => {
        void running.start('/bin/sleep', ['30']);
        return await running.start('/bin/sleep', ['30']);
    },
    'sleep 30 & sleep 30 & echo forked; wait': async (running) => {
        const sleeps = [running.start('/bin/sleep', ['30']), running.start('/bin/sleep', ['30'])];
        await running.say('forked\n');
        await Promise.all(sleeps);
        return 0;
    },
    'test "$(ps -o pgid= -p $$ | tr -d " ")" = "$$" && echo leads || echo follows': async (
        running,
    ) => {
        await running.say(running.pgid === running.pid ? 'leads\n' : 'follows\n');
        return 0;
    },
};

async function sh(running: Running): Promise<number> {
    const [flag, script, ...rest] = running.args;
    const scripted = script === undefined ? undefined : scripts[script];
    if (flag !== '-c' || scripted === undefined || rest.length > 0) {
        unproven(`sh ${running.args.join(' ')}`);
    }
    return await scripted(running);
}

// value: the programs every system has at these paths from the root, as the kernel cases start them.
export const modelled: ReadonlyMap<string, Modelled> = new Map([
    ['/bin/cat', cat],
    ['/bin/pwd', pwd],
    ['/bin/sh', sh],
    ['/bin/sleep', sleep],
    ['/usr/bin/env', env],
]);
