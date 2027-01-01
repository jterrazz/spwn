import { defineStories } from '@jterrazz/design/workshop';

import { Chart } from '../chart';

export default defineStories({
    component: Chart,
    topic: 'Charts',
    summary: 'A measured series with axis labels, a threshold and inspectable samples.',
    stage: 'width',
    args: {
        values: [20, 40, 30, 55, 32, 28, 31, 18, 42, 53, 61, 73, 82, 96, 39, 45],
        label: 'CPU',
        axis: ['1h ago', '100%', 'Now'],
        max: 100,
        say: (n) => `${n}%`,
        threshold: 80,
    },
    states: {
        Gaps: { values: [20, null, 15, null, 95] },
        Flat: { values: [0, 0, 0, 0] },
        Threshold: { threshold: 45 },
    },
});
