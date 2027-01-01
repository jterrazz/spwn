import { defineStories } from '@jterrazz/design/workshop';

import { CreationPlan } from '../creation-plan';

export default defineStories({
    component: CreationPlan,
    topic: 'Machinefiles',
    summary: 'Review a sequence of effects before committing to a machine.',
    stage: 'width',
    args: {
        steps: [
            { id: 'image', title: 'Download Ubuntu', detail: '2.3 GB' },
            { id: 'create', title: 'Create on Mac Mini', detail: '8 GB' },
            { id: 'hold', title: 'Leave it stopped' },
        ],
    },
    states: {
        Deferred: {
            label: 'After your review',
            steps: [
                { id: 'setup', title: 'Install tools', detail: 'Git · Node.js' },
                { id: 'verify', title: 'Check installation' },
            ],
        },
    },
});
