import { defineStories } from '@jterrazz/design/workshop';

import { MachineStatus } from '../machine-status';

export default defineStories({
    component: MachineStatus,
    topic: 'Machines',
    summary: 'The dot always has a readable status.',
    args: { tone: 'ok', label: 'Running' },
    states: {
        Overloaded: { tone: 'warn', label: 'Overloaded' },
        Stopped: { tone: 'off', label: 'Stopped' },
        Offline: { tone: 'bad', label: 'Not reachable' },
        Working: { tone: 'busy', label: 'Starting' },
    },
});
