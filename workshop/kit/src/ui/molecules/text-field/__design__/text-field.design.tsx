import { defineStories } from '@jterrazz/design/workshop';

import { TextField } from '../text-field';

export default defineStories({
    component: TextField,
    topic: 'Controls',
    summary: 'One controlled text input with validation and a named hint.',
    stage: 'width',
    args: { label: 'Name', value: 'dev', onChange: () => undefined },
    states: {
        Empty: { value: '', placeholder: 'Machine name' },
        Invalid: { problem: 'That name is already in use.' },
        Hint: { hint: 'Unique on this device.' },
        Disabled: { disabled: true },
    },
});
