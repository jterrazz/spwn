import { defineStories } from '@jterrazz/design/workshop';

import { MachineIdentity } from '../machine-identity';

export default defineStories({
    component: MachineIdentity,
    topic: 'Machines',
    summary: 'The selected machine, its hardware and state.',
    stage: 'width',
    args: {
        name: 'Mac Mini',
        kind: 'device',
        detail: 'Apple M4 Pro · 14 cores · 64 GB',
        status: { tone: 'ok', label: 'Online' },
    },
    states: {
        Guest: {
            name: 'dev',
            kind: 'guest',
            detail: 'Linux · 4 cores · 8 GB',
            status: { tone: 'off', label: 'Stopped' },
        },
        Unknown: {
            detail: 'Last known configuration',
            status: { tone: 'warn', label: 'Unreachable' },
        },
    },
});
