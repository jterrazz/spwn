import { defineStories } from '@jterrazz/design/workshop';

import { MemoryAllocation } from '../memory-allocation';

export default defineStories({
    component: MemoryAllocation,
    topic: 'Resources',
    summary: 'Reserved memory across a device and its guests.',
    stage: 'width',
    args: {
        capacity: '64 GB',
        parts: [
            { name: 'dev', share: 0.25, slot: 'k2' },
            { name: 'ios-build', share: 0.375, slot: 'k3' },
        ],
        reserve: { name: 'Host', share: 0.125 },
    },
    states: { Idle: { parts: [] }, UnknownReserve: { reserve: undefined } },
});
