import { defineStories } from '@jterrazz/design/workshop';

import { Reading } from '../reading';

export default defineStories({
    component: Reading,
    topic: 'Resources',
    summary: 'Animate changes to a measured number while the window is visible.',
    args: { value: 23, suffix: '%' },
    states: { Zero: { value: 0 }, Memory: { value: 16, suffix: ' GB' } },
    scenarios: {
        Load: {
            steps: { 0: { value: 20 }, 400: { value: 78 }, 1100: { value: 31 } },
            duration: 1800,
        },
    },
});
