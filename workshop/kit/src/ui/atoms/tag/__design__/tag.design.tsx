import { defineStories } from '@jterrazz/design/workshop';

import { Tag } from '../tag';

export default defineStories({
    component: Tag,
    topic: 'Indicators',
    summary: 'Filter by a label.',
    args: { name: 'Development', press: () => undefined },
    states: { Long: { name: 'Continuous integration' } },
});
