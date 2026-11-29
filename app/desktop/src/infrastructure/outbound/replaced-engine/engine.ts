import { tauriTransport } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-tauri/tauri.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { following } from './following.ts';

/** The engine the Mac already runs, asked through the process of the desktop: it is reached, never started. */
export function replacedEngine(): Engine {
    return following(tauriTransport());
}
