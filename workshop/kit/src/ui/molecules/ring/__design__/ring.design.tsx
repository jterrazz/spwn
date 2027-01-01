import { defineStories } from '@jterrazz/design/workshop';

import { Ring } from '../ring';

export default defineStories({
    component: Ring,
    topic: 'Charts',
    summary: 'Proportion of checks passing. Pair with counts.',
    args: { pass: 7, total: 7, failing: false },
    states: { Partial: { pass: 5, failing: true }, None: { pass: 0, failing: true } },
});
