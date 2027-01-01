import { defineJourneys } from '@jterrazz/design/journeys';

import overview from '../../../src/screens/machine-overview/__design__/machine-overview-view.design';
import { machineSamples } from '../../../src/screens/machine-overview/__design__/machines';
import { MachineOverviewView } from '../../../src/screens/machine-overview/machine-overview-view';

export const machines = defineJourneys({
    world: () => ({ stopped: false, inspections: 0 }),
    given: {
        guestIsStopped: (world) => {
            world.stopped = true;
        },
    },
    mount: (world) => (
        <MachineOverviewView
            {...overview.args}
            {...(world.stopped ? machineSamples.stopped() : {})}
            onInspect={() => {
                world.inspections += 1;
            }}
        />
    ),
    screen: 'screens/machine-overview',
    when: {
        inspectsMachine: async (hand) => {
            await hand.press('button', 'Inspect machine');
        },
    },
    expect: {
        seesReading: async (hand, value: string) => {
            await hand.see('text', value);
        },
        noDeviceLoad: async (hand) => {
            await hand.gone('text', '34%');
            await hand.gone('text', '40 GB of 64 GB');
        },
        inspectedOnce: ({ world }) => {
            if (world.inspections !== 1) {
                throw new Error('Expected exactly one inspection request.');
            }
        },
    },
});
