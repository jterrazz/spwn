import { defineStories } from '@jterrazz/design/workshop';

import { MachineOverviewView } from '../machine-overview-view';
import { machineSamples } from './machines';

export default defineStories({
    component: MachineOverviewView,
    summary: 'The machine view never fabricates a sample for an unreachable guest.',
    stage: 'screen',
    args: {
        identity: {
            name: 'Mac Mini',
            kind: 'device',
            detail: 'Apple M4 Pro · 14 cores · 64 GB',
            status: { tone: 'ok', label: 'Online' },
        },
        active: true,
        mac: true,
        load: {
            kind: 'read',
            value: {
                bars: [
                    18, 35, 75, 45, 22, 25, 11, 45, 67, 84, 108, 119, 78, 56, 41, 38, 53, 61, 92,
                    44, 33, 18, 17, 34,
                ],
                high: [10, 11],
            },
            caption: '34%',
        },
        memory: { kind: 'read', value: 0.625, caption: '40 GB of 64 GB' },
        onInspect: () => undefined,
    },
    states: {
        Stopped: machineSamples.stopped(),
        Partial: { memory: { kind: 'missing', reason: 'No reading yet' } },
    },
});
