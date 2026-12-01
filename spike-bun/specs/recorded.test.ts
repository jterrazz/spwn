import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

import { composed } from '../core/core.js';
import { written } from '../core/kernel/call.js';
import { serve } from '../core/kernel/command.js';
import { folder, replaced } from './world.js';

type Asking = {
    call: string;
    confirmed?: boolean;
    input: unknown;
    target?: string;
    told: unknown;
    typed?: string;
};

const recording = path.join(import.meta.dir, '../../app/desktop/specs/pages/engine.json');

// value: the calls of the recording this trial holds: the life of a machine, and the removal of an automation.
const ported = new Set([
    'automations.remove',
    'machines.delete',
    'machines.start',
    'machines.stop',
]);

// invariant: the recording the desktop replays the engine of this tree from is what this program answers on its
// wire, letter for letter, for every call it holds: each is asked on a line of its own, as the desktop asks it.
test('the recording the desktop replays is what the engine answers', async () => {
    const askings = (JSON.parse(readFileSync(recording, 'utf8')) as Asking[]).filter((one) =>
        ported.has(one.call),
    );
    const calls = composed(replaced(folder()), undefined);
    expect(askings.length).toBe(7);
    for (const asked of askings) {
        const { told, ...line } = asked;
        expect(await serve(JSON.stringify(line), calls)).toBe(written(told));
    }
});
