import { defineStories } from '@jterrazz/design/workshop';

import { MachinefileCard } from '../machinefile-card';

export default defineStories({
    component: MachinefileCard,
    topic: 'Machinefiles',
    summary: 'A machine definition with its system and preview availability.',
    stage: 'width',
    args: {
        title: 'Developer',
        description: 'Write code and run tests.',
        system: 'Ubuntu 24.04',
        action: { onPreview: () => undefined },
    },
    states: { Blocked: { action: { reason: 'No compatible device.' } } },
});
