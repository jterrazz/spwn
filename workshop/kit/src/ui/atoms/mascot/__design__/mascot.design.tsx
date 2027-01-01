import { defineStories } from '@jterrazz/design/workshop';

import { Mascot } from '../mascot';

export default defineStories({
    args: {},
    component: Mascot,
    states: { Alone: { accessibilityLabel: 'Studio' } },
    summary: 'The ghost the tools of the studio share, beside the name of each.',
    topic: 'Navigation',
});
