import { defineStories } from '@jterrazz/design/workshop';

import { EmptyState } from '../empty-state';

export default defineStories({
    component: EmptyState,
    topic: 'Feedback',
    summary: 'Explain why a collection is empty and what can be done next.',
    stage: 'width',
    args: {
        title: 'No machines yet',
        description: 'Choose a template to create your first machine.',
    },
    states: {
        Filtered: { title: 'No matches', description: 'Try a different name.' },
        Failed: { title: 'Device unavailable', description: 'Reconnect to load its machines.' },
    },
});
