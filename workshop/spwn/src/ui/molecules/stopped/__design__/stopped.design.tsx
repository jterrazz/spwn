import { defineStories } from '@jterrazz/design/workshop';

import { Stopped } from '../stopped';

export default defineStories({
    component: Stopped,
    topic: 'Machines',
    summary: 'A stopped guest has no live extension measurements.',
    stage: 'width',
    args: { known: true },
    states: { Unknown: { known: false } },
});
