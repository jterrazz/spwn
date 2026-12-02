import type { Engine } from '../../../src/application/gateway/engine.ts';
import { working } from '../../../src/application/gateway/work.ts';
import { compose, failed } from '../../../src/composition/compose.ts';
import { chosen, launched, starting } from '../../../src/composition/launch.ts';
import type { Launch } from '../../../src/composition/launch.ts';
import { nextEngine } from '../../../src/infrastructure/outbound/engine/engine.ts';
import { windowTimer } from '../../../src/infrastructure/outbound/engine/tauri.ts';
import {
    droppedEngine,
    replayedEngine,
    unansweredEngine,
    unlistedEngine,
    unsummedEngine,
} from '../../../src/infrastructure/outbound/replaced-engine/replayed.ts';
import { macosShell } from '../../../src/infrastructure/outbound/shell/macos.ts';
import { demoed } from './demoed.ts';
import { lostTransport, olderTransport, recordedTransport, recordingEngine } from './recorded.ts';

// invariant: a proof draws the demo, as a launch does, unless its page asks for a recording, played back in place of
// invariant: an engine: `?source=recording` is the recording of the engine of this tree drawn as it is, with no socket
// invariant: and no adapter; `?source=engine` is that engine through its adapter, over the socket its recording plays,
// invariant: lost in the middle of every read of a page with `?lost`, one that judges the desktop of a newer extension
// invariant: API than its own with `?older`;
// invariant: any other source is a recording of the replaced engine: `?source=none` is no engine answering, `?unlisted`
// invariant: an engine that has not read its machines, `?unsummed` one that has not read what it says of this Mac,
// invariant: `?dropped` one that stops answering after a second and a half, `?fit=` the verdict its engine opens
// invariant: with. The build of the application never holds this file. The proof holds one work, as the entry does.
const work = working(failed);
const shell = macosShell(work);

async function asking(asked: URLSearchParams, launch: Launch): Promise<Engine> {
    const source = asked.get('source') ?? 'demo';
    if (source === 'demo') {
        return chosen(launch, demoed, { shell, work });
    }
    if (source === 'recording') {
        return recordingEngine();
    }
    if (source === 'engine') {
        if (asked.has('lost')) {
            return nextEngine(lostTransport, windowTimer);
        }
        return nextEngine(asked.has('older') ? olderTransport : recordedTransport, windowTimer);
    }
    if (source === 'none') {
        return unansweredEngine('/Users/you/engine.sock', work);
    }
    if (asked.has('unlisted')) {
        return await unlistedEngine(source, work);
    }
    if (asked.has('unsummed')) {
        return await unsummedEngine(source, work);
    }
    if (asked.has('dropped')) {
        return await droppedEngine(source, { after: 1500, at: '/Users/you/engine.sock' }, work);
    }
    return await replayedEngine(source, work, asked.get('fit') ?? undefined);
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
    return compose(starting(shell, launch), work, await asking(asked, launch)).open(page);
}

void proof(new URLSearchParams(globalThis.location.search), globalThis.document);
