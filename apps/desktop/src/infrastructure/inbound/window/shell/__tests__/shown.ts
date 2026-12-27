import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../outbound/fixture/fleet.ts';
import type { ShellView } from '../view.ts';

// value: the fleet of the demo as the shell is handed it: two devices that answer, one away, a machine silent.
export const SHOWN: ShellView = {
    devices: [
        {
            id: 'mac-mini',
            local: true,
            machines: [
                {
                    icon: 'code',
                    id: 'domekitchen-linux',
                    name: 'domekitchen-linux',
                    tone: 'warn',
                    word: 'Running',
                },
                {
                    icon: 'term',
                    id: 'domekitchen-macos',
                    name: 'domekitchen-macos',
                    tone: 'ok',
                    word: 'Running',
                },
                {
                    icon: 'wrench',
                    id: 'tmp-bench9',
                    name: 'tmp-bench9',
                    tone: 'off',
                    word: 'Stopped',
                },
                {
                    icon: 'wrench',
                    id: 'tmp-desktop7-build',
                    name: 'tmp-desktop7-build',
                    tone: 'warn',
                    word: 'Not answering',
                },
            ],
            name: 'Mac mini',
            reach: 'ok',
        },
        {
            id: 'macbook-pro',
            local: false,
            machines: [
                {
                    icon: 'server',
                    id: 'web-server',
                    name: 'web-server',
                    tone: 'ok',
                    word: 'Running',
                },
            ],
            name: 'MacBook Pro',
            reach: 'ok',
        },
        {
            id: 'mac-mini-old',
            local: false,
            machines: [
                {
                    icon: 'server',
                    id: 'strand-superstructure',
                    name: 'strand-superstructure',
                    tone: 'off',
                    word: 'Away since Dec 10',
                },
            ],
            name: 'Mac mini (old)',
            reach: 'away',
            word: 'Away since Dec 10',
        },
    ],
    engine: { pose: 'look', said: 'Engine ready · 1.0.0-beta.5' },
    extensions: { usage: 'Usage' },
    machinefiles: { webdev: "Software developer's computer" },
    now: 3,
    running: [],
};

// value: the fleet the shell hands its pages: the demo's, on a clock that never ticks.
export const FLEET: Fleet = fixtureFleet({ timer: { after: () => () => undefined } });
