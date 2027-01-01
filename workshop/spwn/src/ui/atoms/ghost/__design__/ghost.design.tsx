import { defineStories } from '@jterrazz/design/workshop';

import { Ghost } from '../ghost';

export default defineStories({
    component: Ghost,
    topic: 'Identity',
    summary: 'The mascot conveys activity, focus or rest.',
    args: { pose: 'look', size: 64, name: 'Spwn' },
    states: {
        Waiting: { pose: 'breath' },
        Progress: { pose: 'fill' },
        Sleeping: { pose: 'sleep' },
    },
    axes: { size: [20, 64, 120] },
});
