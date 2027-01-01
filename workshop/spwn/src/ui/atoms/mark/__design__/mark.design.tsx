import { defineStories } from '@jterrazz/design/workshop';

import { Mark } from '../mark';

export default defineStories({
    component: Mark,
    topic: 'Identity',
    summary: 'Monochrome symbols shared by navigation and commands.',
    args: { name: 'stack' },
    states: {
        house: { name: 'house' },
        pulse: { name: 'pulse' },
        journal: { name: 'journal' },
        shelf: { name: 'shelf' },
        draft: { name: 'draft' },
        blocks: { name: 'blocks' },
        device: { name: 'device' },
        guest: { name: 'guest' },
        preferences: { name: 'preferences' },
    },
});
