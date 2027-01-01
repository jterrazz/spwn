import { defineStories } from '@jterrazz/design/workshop';

import { Choice } from '../choice';

export default defineStories({
    component: Choice,
    topic: 'Commands',
    summary: 'Reconcile a requested selection with the value approved by the caller.',
    stage: 'width',
    args: {
        label: 'Image',
        value: 'ubuntu',
        options: [
            ['ubuntu', 'Ubuntu 24.04'],
            ['mac', 'macOS'],
        ],
        choose: () => undefined,
    },
    states: { Mac: { value: 'mac' } },
});
