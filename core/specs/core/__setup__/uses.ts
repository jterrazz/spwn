import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { World } from '../../../engine/engine/composition.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import { state as stateOf } from '../../../kernel/configuration/place.ts';
import { scratch } from './machines.ts';

// value: the home of an account where one terminal chose dev, and the file of its choice.
export async function choosing(): Promise<{
    readonly home: NonNullable<World['home']>;
    readonly kept: string;
}> {
    const path = scratch('home');
    const state = stateOf(() => path);
    mkdirSync(join(state, 'use'), { mode: 0o700, recursive: true });
    const kept = join(state, 'use', 's41-t9');
    writeFileSync(kept, '{"machine":"dev","since":"2026-11-30T14:02:00Z"}\n');
    const system = createSystem(
        realKernel((code) => {
            throw new Error(`the proof was asked to end with ${String(code)}`);
        }),
    );
    const opened = await system.opened(state, path);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    return { home: { files: async () => await opened.local.files(path), path }, kept };
}
