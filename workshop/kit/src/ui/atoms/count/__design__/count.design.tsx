import { defineStories } from '@jterrazz/design/workshop';

import { Count } from '../count';

export default defineStories({
    component: Count,
    topic: 'Indicators',
    summary: 'A count with a named unit.',
    args: { label: 'Machines', n: 3 },
    states: { Zero: { n: 0 }, Large: { n: 124 } },
});
