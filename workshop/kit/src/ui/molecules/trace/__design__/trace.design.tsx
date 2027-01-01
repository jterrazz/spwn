import { defineStories } from '@jterrazz/design/workshop';

import { Trace } from '../trace';

export default defineStories({
    component: Trace,
    topic: 'Charts',
    summary: 'One slot per reading. Missing data stays blank.',
    stage: 'width',
    args: {
        series: {
            bars: [
                18, 24, 16, 19, 33, 45, 75, 43, 27, 19, 14, 9, 23, 17, 28, 40, 52, 48, 20, 19, 16,
                37, 29, 25,
            ],
        },
        label: 'CPU percentage',
    },
    states: {
        Gaps: { series: { bars: [43, 12, 0, 0, 54, 23], gaps: [2, 3] } },
        Overload: { series: { bars: [40, 55, 121, 117, 30, 51], high: [2, 3] } },
        Inspect: { marker: 8 },
    },
    scenarios: {
        Inspect: {
            duration: 2400,
            at: (time) => ({ marker: Math.min(23, Math.floor(time / 100)) }),
        },
    },
});
