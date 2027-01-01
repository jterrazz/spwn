import { defineStories } from '@jterrazz/design/workshop';

import { ShareBar } from '../share-bar';

export default defineStories({
    component: ShareBar,
    topic: 'Charts',
    summary: 'Memory shares on one common scale.',
    stage: 'width',
    args: {
        size: 'xl',
        parts: [
            { name: 'dev', share: 0.25, slot: 'k1' },
            { name: 'ios-build', share: 0.4, slot: 'k2' },
        ],
    },
    states: {
        Reserved: { kept: { name: 'Host', share: 0.2 } },
        Adding: { adding: { name: 'New', share: 0.1 } },
        Leaving: { leaving: 'dev' },
        Empty: { parts: [] },
    },
});
