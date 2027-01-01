import { defineStories } from '@jterrazz/design/workshop';

import { Dots } from '../dots';

export default defineStories({
    component: Dots,
    topic: 'Resources',
    summary: 'An inline list whose separators disappear at a line break.',
    stage: 'width',
    args: {
        parts: [
            ['device', 'Apple M4 Pro'],
            ['cpu', '14 cores'],
            ['ram', '64 GB'],
        ],
    },
    states: { Single: { parts: [['device', 'Mac Mini']] } },
});
