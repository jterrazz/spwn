import { writes } from '../kernel/step/step.ts';
import type { Step } from '../kernel/step/step.ts';
import type { Restart } from './defaults.ts';

export type { Restart } from './defaults.ts';

// value: the words that end a process, by the system's own `killall`, so one a person keeps first on their PATH never runs
// in its place.
const ends = '/usr/bin/killall "$1" 2>/dev/null || :';

const restarted: readonly Restart[] = ['ControlCenter', 'Dock', 'Finder', 'SystemUIServer'];

// invariant: a restart names one of four processes, the closed list of the manifest, and ends it so macOS starts it
// again and it reads its defaults anew; a process that is not running is nothing to restart. A default of a plugin and
// an effect of the store restart by this one step, so the core finds every restart a plan holds, and the night runs
// none (the orchestrator's ruling of L4b, 2026-12-15).
export function restarts(named: Restart): Step {
    return writes(`restart ${named}, so it reads the defaults written`, [
        '/bin/sh',
        '-c',
        ends,
        'sh',
        named,
    ]);
}

// value: the process a step restarts, none for a step that is no restart.
export function restartOf(step: Step): Restart | undefined {
    const run = step.run();
    const named = run[4];
    return run.length === 5 && run[0] === '/bin/sh' && run[2] === ends
        ? restarted.find((one) => one === named)
        : undefined;
}
