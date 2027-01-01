import { defineStories } from '@jterrazz/design/workshop';

import { Button } from '../button';

export default defineStories({
    component: Button,
    topic: 'Controls',
    summary: 'Trigger one named action. Confirmation belongs to the caller.',
    args: { children: 'New machine', press: () => undefined, weight: 'primary' },
    states: {
        Secondary: { weight: 'secondary', children: 'Cancel' },
        Quiet: { weight: 'quiet', children: 'Details' },
        Danger: { weight: 'danger', children: 'Delete' },
        Disabled: { disabled: true },
        Compact: { small: true },
    },
    axes: { weight: ['primary', 'secondary', 'danger', 'quiet'], small: [true, false] },
});
