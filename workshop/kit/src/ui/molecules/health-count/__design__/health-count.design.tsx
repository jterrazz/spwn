import { defineStories } from '@jterrazz/design/workshop';

import { HealthCount } from '../health-count';

export default defineStories({
    component: HealthCount,
    topic: 'Indicators',
    summary: 'Health as a fraction with accessible context.',
    args: { pass: 7, total: 7, title: 'All checks pass', failing: false },
    states: { Failing: { pass: 5, failing: true, title: '5 of 7 checks pass' } },
});
