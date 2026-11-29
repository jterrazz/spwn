import {
    replayedEngine,
    unansweredEngine,
} from '../infrastructure/outbound/replaced-engine/replayed.ts';
import { shell } from '../infrastructure/outbound/shell/macos.ts';
import { compose } from './compose.ts';

/**
 * The desktop of a proof: the same composition, over a recorded world played back in place of an engine. The page
 * that loads it names the world, `?world=`, the verdict its engine opens with, `?fit=`, or `?world=none` for no
 * engine answering; the build of the application never holds this file.
 */
export async function proof(asked: URLSearchParams, page: Document): Promise<() => void> {
    const world = asked.get('world') ?? 'two-macs';
    const engine =
        world === 'none'
            ? unansweredEngine('/Users/you/engine.sock')
            : await replayedEngine(world, asked.get('fit') ?? undefined);
    return compose(shell, engine).open(page);
}

void proof(new URLSearchParams(globalThis.location.search), globalThis.document);
