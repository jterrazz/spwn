import { defineStories } from '@jterrazz/design/workshop';

import { Gauge } from '../gauge';

export default defineStories({
    component: Gauge,
    topic: 'Charts',
    summary: 'Memory occupancy from a fraction between zero and one.',
    stage: 'width',
    args: { ratio: 0.68 },
    states: { Full: { ratio: 1 }, Zero: { ratio: 0 }, Critical: { ratio: 0.95 } },
    scenarios: { Allocate: { duration: 1200, at: (time) => ({ ratio: time / 1200 }) } },
});
