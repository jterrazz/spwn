import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the program that sets the power of a Mac, by its absolute path, as an admin step names it.
const pmset = '/usr/bin/pmset';

// value: the file macOS keeps the power settings of the system in, which `pmset` writes.
const power = '/Library/Preferences/com.apple.PowerManagement.plist';

// invariant: the Mac never sleeps on every power source, `pmset -a sleep 0`, its display left to sleep as it does; the
// undo gives it one minute, the least a sleeping Mac waits, as `pmset` counts it. Each step is an admin step, named in
// the plan with its exact command and run only through the authorization the owner gives it by day.
export function effect(): Effect {
    return new Effect({
        admin: true,
        name: 'never-sleeps',
        set: never,
        summary: 'Whether the Mac never sleeps.',
        thisMac: true,
        undo: [
            writes(
                'let the Mac sleep again after a minute idle',
                [pmset, '-a', 'sleep', '1'],
                power,
            ).asRoot(),
        ],
    });
}

function never(value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error('it takes `on` alone: take the setting back to let the Mac sleep');
    }
    return [writes('keep the Mac from ever sleeping', [pmset, '-a', 'sleep', '0'], power).asRoot()];
}
