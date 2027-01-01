import { defineStories } from '@jterrazz/design/workshop';

import { Dot } from '../dot';

export default defineStories({
    component: Dot,
    topic: 'Indicators',
    summary: 'Pair a signal with visible state text.',
    args: { tone: 'ok' },
    states: {
        Idle: { tone: 'off' },
        Loading: { tone: 'busy' },
        Warning: { tone: 'warn' },
        Error: { tone: 'bad' },
        Settled: { ripple: true },
    },
    scenarios: {
        Connect: {
            steps: {
                0: { tone: 'off' },
                300: { tone: 'busy' },
                1000: { tone: 'ok', ripple: true },
            },
            duration: 1800,
        },
    },
});
