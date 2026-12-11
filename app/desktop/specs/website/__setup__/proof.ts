import type { Engine } from '../../../src/application/gateway/engine.ts';
import type { Shell } from '../../../src/application/gateway/shell.ts';
import { working } from '../../../src/application/gateway/work.ts';
import { compose, failed } from '../../../src/composition/compose.ts';
import { chosen, launched, starting } from '../../../src/composition/launch.ts';
import type { Launch } from '../../../src/composition/launch.ts';
import { nextEngine } from '../../../src/infrastructure/outbound/engine/engine.ts';
import { windowTimer } from '../../../src/infrastructure/outbound/engine/tauri.ts';
import { macosShell } from '../../../src/infrastructure/outbound/shell/macos.ts';
import { demoed } from './demoed.ts';
import { operating } from './operating.ts';
import {
    absentTransport,
    lostTransport,
    olderTransport,
    recordedTransport,
    recordingEngine,
    unmarkedTransport,
} from './recorded.ts';
import { refusing } from './refusals.ts';

// invariant: a proof draws the demo, as a launch does, with a feed of operations under `?source=operating`, unless its
// invariant: page asks for a recording, played back in place of
// invariant: an engine: `?source=recording` is the recording of the engine of this tree drawn as it is, with no socket
// invariant: and no adapter; `?source=engine` is that engine through its adapter, over the socket its recording plays,
// invariant: lost in the middle of every read of a page with `?lost`, one that judges the desktop of a newer extension
// invariant: API than its own with `?older`, one in a home with no marker with `?unmarked`, and one that does not run
// invariant: because it refused its start with `?refused=memory` or `?refused=foreign`, read by the shell. The build of
// invariant: the application never holds this file. The proof holds one work, as the entry does.
const work = working(failed);

// value: the Mac a proof's shell says it read, since a browser has no process to read one: Apple silicon, with the
// value: room of the reference's This Mac free; and the app it names, the release's, which no process names here.
const mac = macosShell(work, { app: 'Spwn', mac: { chip: 'apple', free: 182_000_000_000 } });

// value: the shell of the proof: the Mac's, whose engine refused its start as `?refused=` names, when it names one.
function shellOf(asked: URLSearchParams): Shell {
    const refused = asked.get('refused');
    return refused === null ? mac : refusing(mac, refused);
}

async function asking(asked: URLSearchParams, launch: Launch, shell: Shell): Promise<Engine> {
    const source = asked.get('source') ?? 'demo';
    if (source === 'demo') {
        return chosen(launch, demoed, { shell, work });
    }
    if (source === 'operating') {
        return operating(chosen(launch, demoed, { shell, work }));
    }
    if (source === 'recording') {
        return recordingEngine();
    }
    if (asked.has('lost')) {
        return nextEngine(lostTransport, windowTimer, shell.app);
    }
    if (asked.has('unmarked')) {
        return chosen(launch, undefined, { shell, transport: unmarkedTransport, work });
    }
    if (asked.has('refused')) {
        return chosen(launch, undefined, { shell, transport: absentTransport, work });
    }
    return nextEngine(
        asked.has('older') ? olderTransport : recordedTransport,
        windowTimer,
        shell.app,
    );
}

// invariant: what a proof's page asks is read as the words of a launch: `?variant=empty&page=machine/overview
// invariant: &collapsed` is `--variant empty --page machine/overview --collapsed`.
function worded(asked: URLSearchParams): string[] {
    return [...asked.entries()].flatMap(([name, value]) =>
        name === 'source' ? [] : [`--${name}`, value],
    );
}

/** The desktop of a proof: the same composition, over the source its page asks for. */
export async function proof(asked: URLSearchParams, page: Document): Promise<() => void> {
    const launch = launched('dev', worded(asked));
    const shell = shellOf(asked);
    return compose(starting(shell, launch), work, await asking(asked, launch, shell)).open(page);
}

void proof(new URLSearchParams(globalThis.location.search), globalThis.document);
