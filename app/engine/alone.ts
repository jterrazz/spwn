import { compose as composeEngine, dumpOf } from '@spwn/core/engine/engine';
import type { Line, Log as Logged } from '@spwn/core/engine/engine';
import { doctorOf, logsOf } from '@spwn/core/engine/engine/contract/life';
import { statusOf } from '@spwn/core/engine/engine/contract/status';
import { uninstallOf } from '@spwn/core/engine/engine/contract/uninstall';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { linksOf, socket } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { declaredCore, declaredLogSources } from './declared.ts';
import { Life } from './life.ts';
import { Log, logFile, logFolder } from './log.ts';
import { foreign } from './modes.ts';
import { placed } from './placed.ts';
import type { Placing } from './placed.ts';
import { recall } from './recall.ts';
import { refusedLast } from './refusing.ts';
import { anew, installOf, placesOf } from './shipped.ts';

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

// value: why the last start of the engine of a home was refused, as it left it in its folder of state; none when it was
// not, or when nothing there can be read.
export async function lastRefusal(
    context: Context,
    given: Pick<Given, 'home'> & { readonly system: Parameters<typeof refusedLast>[1]['system'] },
): ReturnType<typeof refusedLast> {
    const { state } = placesOf(given.home);
    return await refusedLast(context, { home: given.home, state, system: given.system });
}

// value: what a process of the command line is given to answer the calls it answers alone.
export type Given = Placing & { readonly cwd: string };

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

// value: why the state here is another's or cannot be held, empty when it can be or there is none.
async function foreignTo(
    system: ReturnType<typeof anew>['system'],
    state: string,
    home: string,
): Promise<string> {
    const standing = await system.standing(state, home);
    if (standing === undefined) {
        return '';
    }
    const folder = 'refused' in standing ? standing.refused : await standing.local.held(state);
    if (typeof folder === 'string') {
        return folder;
    }
    await folder.close();
    return '';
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
    const at = { home: given.home, state, system: made.system };
    const life = new Life({
        foreign: async () => await foreignTo(made.system, state, given.home),
        links: linksOf(given.home),
        refused: async (context) => await refusedLast(context, at),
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
        (await placed(given, made)) ??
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
    const closed = bind(statusOf, async (context) => {
        const refused = await refusedLast(context, at);
        return {
            open: false,
            pid: 0,
            ...(refused === undefined ? {} : { refused: refused.says, repair: refused.repair }),
            since: '',
            socket: state === '' ? '' : join(state, socket),
        };
    });
    return [
        ...core.calls.filter((call) => owned(call.meta().name)),
        ...core.calls
            .filter((call) => call.meta().name === dumpOf.name)
            .map((open) => closedDump(given, made, { open, state })),
        closed,
    ];
}
