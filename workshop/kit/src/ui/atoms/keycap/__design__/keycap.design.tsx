import { defineStories } from '@jterrazz/design/workshop';

import { Keycap } from '../keycap';

export default defineStories({
    component: Keycap,
    topic: 'Controls',
    summary: 'Keyboard equivalent of an action.',
    args: { children: '⌘' },
    states: { Enter: { children: '↵' }, Escape: { children: 'esc' } },
});
