import { defineStories } from '@jterrazz/design/workshop';

import { CommandOption } from '../command-option';

export default defineStories({
    component: CommandOption,
    topic: 'Commands',
    summary: 'A keyboard-selected result, with a reason when blocked.',
    stage: 'width',
    args: {
        id: 'go',
        label: 'Machines',
        selected: true,
        description: 'Workspace',
        action: { onChoose: () => undefined },
    },
    states: {
        Idle: { selected: false },
        Blocked: { action: { reason: 'Device offline' }, description: 'Device offline' },
    },
});
