import { defineStories } from '@jterrazz/design/workshop';

import { Toast } from '../toast';

export default defineStories({
    component: Toast,
    topic: 'Feedback',
    summary: 'A short acknowledgement of a completed action.',
    stage: 'width',
    args: { children: 'Copied' },
    states: { Saved: { children: 'Draft saved' } },
});
