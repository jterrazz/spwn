import type { Engine } from '../application/gateway/engine.ts';
import {
    droppedEngine,
    replayedEngine,
    unansweredEngine,
    unlistedEngine,
    unsummedEngine,
} from '../infrastructure/outbound/replaced-engine/replayed.ts';
import { shell } from '../infrastructure/outbound/shell/macos.ts';
import { compose } from './compose.ts';

// invariant: a proof plays a recorded world back in place of an engine: `?world=none` is no engine answering,
// invariant: `?unlisted` an engine that has not read its machines, `?unsummed` one that has not read what it says
// invariant: of this Mac, `?dropped` one that stops answering after a second and a half, `?fit=` the verdict its
// invariant: engine opens with. The build of the application never holds this file.
async function asking(asked: URLSearchParams): Promise<Engine> {
    const world = asked.get('world') ?? 'two-macs';
    if (world === 'none') {
        return unansweredEngine('/Users/you/engine.sock');
    }
    if (asked.has('unlisted')) {
        return await unlistedEngine(world);
    }
    if (asked.has('unsummed')) {
        return await unsummedEngine(world);
    }
    if (asked.has('dropped')) {
        return await droppedEngine(world, '/Users/you/engine.sock', 1500);
    }
    return await replayedEngine(world, asked.get('fit') ?? undefined);
}

/** The desktop of a proof: the same composition, over the engine its page asks for by `?world=` and `?fit=`. */
export async function proof(asked: URLSearchParams, page: Document): Promise<() => void> {
    return compose(shell, await asking(asked)).open(page);
}

void proof(new URLSearchParams(globalThis.location.search), globalThis.document);
