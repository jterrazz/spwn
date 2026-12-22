import { compose as composeEngine, dumpOf } from '@spwn/core/engine/engine';
import type { Installed, Line, Log as Logged } from '@spwn/core/engine/engine';
import { doctorOf, logsOf } from '@spwn/core/engine/engine/contract/life';
import { statusOf } from '@spwn/core/engine/engine/contract/status';
import { uninstallOf } from '@spwn/core/engine/engine/contract/uninstall';
import type { realKernel } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { app, clean, socket } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { declaredCore, declaredLogSources } from './declared.ts';
import { Life } from './life.ts';
import { Log, logFile, logFolder } from './log.ts';
import { foreign } from './modes.ts';
import { recall } from './recall.ts';
import { anew, commandLine, installOf, placesOf } from './shipped.ts';

// value: the calls the command line answers by itself with no engine, as the oracle's `Unheld` names them
// (Go `core/engine/engine/composition.go:948`): the doctor, the log and the uninstall; and the status, which says Spwn
// is not open as its answer and exits 0, never as a refusal (E2E-FIX-A #6); and the dump of the memory, read under the
// engine's own lock.
export const unheld: readonly string[] = [
    doctorOf.name,
    logsOf.name,
    dumpOf.name,
    statusOf.name,
    uninstallOf.name,
];

// value: whether the engine's own call of that name is handed back as it is: an unheld call but the status and the dump.
function owned(name: string): boolean {
    return unheld.includes(name) && name !== statusOf.name && name !== dumpOf.name;
}

// value: what a process of the command line is given to answer the calls it answers alone.
export type Given = {
    readonly cwd: string;
    readonly executable: string;
    readonly home: string;
    readonly kernel: ReturnType<typeof realKernel>;
    readonly mac: boolean;
};

// value: how often a follow with no folder of state looks again for one, as often as a follow looks for new lines.
const looked = 200;

// invariant: with no engine, the log is read from the folder of the program's state as a reader with no engine opens
// it, held by its descriptor and never made: a folder not there holds no line, and one that is not the program's own
// refuses the read, naming what stands there (Go `app/engine/engine.go:1003`). A follow of a folder not there keeps
// following until it is interrupted, looking for the folder again at each tick and making nothing, and once it stands
// answers what is written in it.
function closedLog(given: Given, made: ReturnType<typeof anew>, state: string): Logged {
    return {
        file: () => (state === '' ? '' : join(state, logFolder, logFile)),
        read: async (context: Context, follow: boolean, each: (lines: readonly Line[]) => void) => {
            if (state === '') {
                each([]);
                return;
            }
            let opened = await made.system.standing(state, given.home);
            if (opened === undefined) {
                each([]);
            }
            while (opened === undefined) {
                if (!follow) {
                    return;
                }
                await given.kernel.clock.timer(given.kernel.clock.now() + looked, context.signal);
                if (context.signal.aborted) {
                    return;
                }
                opened = await made.system.standing(state, given.home);
            }
            if ('refused' in opened) {
                throw foreign.of(`${state}: ${opened.refused}`);
            }
            const folder = await opened.local.held(state);
            if (typeof folder === 'string') {
                throw foreign.of(`${state}: ${folder}`);
            }
            try {
                await new Log({ folder, wait: opened.local.wait }).read(context, follow, each);
            } finally {
                await folder.close();
            }
        },
    };
}

// invariant: only the installer location of this channel identifies a bundled CLI. Keep the engine's
// separate test for an administrator prompt unchanged. A plan must not create state before first launch.
async function bundled(
    given: Given,
    made: ReturnType<typeof anew>,
): Promise<Installed | undefined> {
    if (!given.mac || given.home === '/' || !clean(given.home)) {
        return undefined;
    }
    const folder = join('Applications', `${app}.app`);
    const real = await given.kernel.boot.realpath(given.executable);
    if ('errno' in real || real.value !== join(given.home, folder, commandLine)) {
        return undefined;
    }
    return { app: folder, apps: made.homed.files, at: given.home, program: commandLine };
}

// invariant: the dump of a closed memory answers what the open one would, over every store the whole program declares.
// It holds the engine's lock shared while it reads and lets it go once answered, so no engine opens the memory
// meanwhile and an engine that holds it refuses the read. Where nothing was ever made it answers no row and makes
// nothing. The program is composed only once the dump is asked.
function closedDump(
    given: Given,
    made: ReturnType<typeof anew>,
    at: { readonly open: Handler; readonly state: string },
): Handler {
    return {
        invoke: async (context, input, each) => {
            const { recall: read } = declaredCore(given.kernel);
            const [[dump], done] = await recall(
                context,
                { home: given.home, state: at.state, system: made.system },
                async (_context, place) => await read(place?.folder, place?.uid ?? 0),
            );
            try {
                return await (dump ?? at.open).invoke(context, input, each);
            } finally {
                await done();
            }
        },
        meta: () => at.open.meta(),
    };
}

// invariant: the calls the command line answers alone are the engine's own, composed in the process of the command
// line over the real system of this computer, as the oracle's command line composed the whole program (Go
// `app/cli/main.go:63`): the process is no engine held open, so it answers no socket, holds no end and reads the log
// from the folder of the state, which nothing here makes; where the program is installed is read as the engine reads
// it, through the door of a state that stands. Only the unheld calls are handed back; a program that cannot be
// composed, or an install that cannot be read, refuses them all.
export async function alone(given: Given): Promise<readonly Handler[]> {
    const made = anew(given);
    const { state } = placesOf(given.home);
    const life = new Life({
        foreign: async () => {
            const standing = await made.system.standing(state, given.home);
            if (standing === undefined) {
                return '';
            }
            const folder =
                'refused' in standing ? standing.refused : await standing.local.held(state);
            if (typeof folder === 'string') {
                return folder;
            }
            await folder.close();
            return '';
        },
        senses: {
            dial: given.kernel.dial,
            executable: given.kernel.self.executable,
            lstat: given.kernel.boot.lstat,
            stat: given.kernel.boot.stat,
        },
        state,
    });
    const standing = await made.system.standing(state, given.home);
    const install =
        (await bundled(given, made)) ??
        (standing === undefined || 'refused' in standing
            ? undefined
            : await installOf(given.kernel, standing.local, given.executable));
    if (install instanceof FailureError) {
        throw install;
    }
    const core = composeEngine({
        ...made.world,
        ...(install === undefined ? {} : { install }),
        logSources: declaredLogSources(given.kernel),
        log: closedLog(given, made, state),
        process: life,
    });
    const closed = bind(
        statusOf,
        async () =>
            await Promise.resolve({
                open: false,
                pid: 0,
                since: '',
                socket: state === '' ? '' : join(state, socket),
            }),
    );
    return [
        ...core.calls.filter((call) => owned(call.meta().name)),
        ...core.calls
            .filter((call) => call.meta().name === dumpOf.name)
            .map((open) => closedDump(given, made, { open, state })),
        closed,
    ];
}
