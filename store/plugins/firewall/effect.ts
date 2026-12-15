import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the firewall's own program, by its absolute path, as an admin step names it.
const socketfilterfw = '/usr/libexec/ApplicationFirewall/socketfilterfw';

// value: the files macOS keeps the firewall's state in, from the root: its network extension's settings.
const state = [
    '/Library/Preferences/com.apple.networkextension.plist',
    '/Library/Preferences/com.apple.networkextension.necp.plist',
] as const;

// invariant: the firewall of macOS is turned on, `socketfilterfw --setglobalstate on`, its list of apps allowed left as
// it is; the undo turns it off. Each step is an admin step, named in the plan with its exact command and run only
// through the authorization the owner gives it by day.
export function effect(): Effect {
    return new Effect({
        admin: true,
        name: 'firewall',
        set: on,
        summary: 'Whether the firewall of macOS is on.',
        thisMac: true,
        undo: [
            writes(
                'turn the firewall off',
                [socketfilterfw, '--setglobalstate', 'off'],
                ...state,
            ).asRoot(),
        ],
    });
}

function on(value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error('it takes `on` alone: take the setting back to turn the firewall off');
    }
    return [
        writes(
            'turn the firewall on',
            [socketfilterfw, '--setglobalstate', 'on'],
            ...state,
        ).asRoot(),
    ];
}
