import { defineStories } from '@jterrazz/design/workshop';

import { OperationLine } from '../operation-line';

export default defineStories({
    component: OperationLine,
    topic: 'Machines',
    summary: 'Relative durations describe stages of an operation.',
    stage: 'width',
    args: {
        steps: [
            { name: 'Download', usually: 4 },
            { name: 'Create', usually: 2 },
            { name: 'Check', usually: 1 },
        ],
        at: 1,
        done: 'Ready',
        label: 'Create a machine',
        running: 0.4,
    },
    states: { Starting: { at: 0, running: 0 }, Complete: { at: 3, running: 1 } },
    scenarios: {
        Create: {
            duration: 2100,
            at: (time) => ({ at: Math.floor(time / 700), running: (time % 700) / 700 }),
        },
    },
});
