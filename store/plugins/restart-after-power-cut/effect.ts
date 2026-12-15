import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the program that sets how a Mac starts, by its absolute path, as an admin step names it.
const systemsetup = '/usr/sbin/systemsetup';

// value: the file macOS keeps the power settings of the system in, where the restart after a power cut is kept.
const power = '/Library/Preferences/com.apple.PowerManagement.plist';

// invariant: the Mac starts again by itself once the power comes back, `systemsetup -setrestartpowerfailure on`; the
// undo turns it off. A Mac that cannot, a virtual one among them, answers so and stops the step. Each step is an admin
// step, named in the plan with its exact command and run only through the authorization the owner gives it by day.
export function effect(): Effect {
    return new Effect({
        admin: true,
        name: 'restart-after-power-cut',
        set: restart,
        summary: 'Whether the Mac starts again by itself after a power cut.',
        thisMac: true,
        undo: [
            writes(
                'leave the Mac off after a power cut',
                [systemsetup, '-setrestartpowerfailure', 'off'],
                power,
            ).asRoot(),
        ],
    });
}

function restart(value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error(
            'it takes `on` alone: take the setting back to leave the Mac off after a cut',
        );
    }
    return [
        writes(
            'start the Mac again by itself after a power cut',
            [systemsetup, '-setrestartpowerfailure', 'on'],
            power,
        ).asRoot(),
    ];
}
