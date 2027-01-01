import { defineStories } from '@jterrazz/design/workshop';

import { Row } from '../row';

export default defineStories({
    component: Row,
    topic: 'Layout',
    summary: 'One entry in a collection. Only actionable entries receive a callback.',
    stage: 'width',
    args: { children: 'Mac Mini' },
    states: {
        Interactive: { open: () => undefined },
        Tall: { two: true, children: 'Build server' },
    },
});
