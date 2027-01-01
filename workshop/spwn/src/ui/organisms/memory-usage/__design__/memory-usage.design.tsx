import { defineStories } from '@jterrazz/design/workshop';

import { MemoryUsage } from '../memory-usage';

export default defineStories({
    component: MemoryUsage,
    topic: 'Resources',
    summary: 'A measured value or the reason it is missing.',
    stage: 'width',
    args: { reading: { kind: 'read', value: 0.625, caption: '40 GB of 64 GB' } },
    states: { Unavailable: { reading: { kind: 'missing', reason: 'No reading yet' } } },
    scenarios: {
        Refresh: {
            steps: {
                0: { reading: { kind: 'missing', reason: 'No reading yet' } },
                600: { reading: { kind: 'read', value: 0.625, caption: '40 GB of 64 GB' } },
            },
            duration: 1300,
        },
    },
});
