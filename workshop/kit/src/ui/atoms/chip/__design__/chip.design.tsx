import { defineStories } from '@jterrazz/design/workshop';

import { Chip } from '../chip';

export default defineStories({
    component: Chip,
    topic: 'Indicators',
    summary: 'Short metadata or a reversible selection.',
    args: { children: 'Preview' },
    states: {
        Selected: { solid: true },
        Interactive: { children: 'Linux', press: () => undefined },
    },
});
