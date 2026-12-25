import {
    clock,
    line,
    lined,
    heard as read,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { drawn, heard } from '../../extensions/__tests__/drawn.tsx';
import { module } from '../tab.tsx';

export const host = 'This Mac';
export const remote = 'linked:dev';
const guest = 'linked-dev';
export const digest = '0123456789abcdef';
const listed = { answer: { files: [{ file: 'base.yaml', matches: false, source: 'project' }] } };
const machines = [
    { id: host, kind: 'this-mac', name: host, title: 'Studio', state: 'running' },
    { id: guest, name: remote, state: 'running' },
];

export function seats(remove: boolean) {
    const calls: unknown[] = [];
    const steps = remove ? [] : [{ key: 'apps', does: 'install app' }];
    const fleet = engineFleet({
        timer: clock(),
        transport: lined((call, input, tell, word) => {
            if (call === 'machines.list') {
                tell(line({ answer: { machines } }));
            }
            if (call === 'devices.list') {
                tell(line({ answer: { devices: [], linked: [{ name: 'dev' }] } }));
            }
            if (call.startsWith('machinefile.')) {
                calls.push([call, input, word]);
                if (call === 'machinefile.list') {
                    tell(line(listed));
                } else if (call === 'machinefile.plan') {
                    tell(
                        line({
                            answer: {
                                steps,
                                digest: input.only === undefined ? 'initial' : digest,
                            },
                        }),
                    );
                } else if (input.remove === 'true' && input.seen === undefined) {
                    tell(
                        line({
                            failure: {
                                code: 'machinefile.unseen',
                                when: 'Review',
                                subject: `${digest}, the plan on This Mac: remove old`,
                            },
                        }),
                    );
                } else {
                    tell(line({ answer: {} }));
                }
            }
            return () => undefined;
        }),
    });
    read(fleet.devices);
    const seen = heard();
    const tab = (machine: string) => (
        <Overlaying>{drawn(<module.Tab machine={machine} />, fleet, seen)}</Overlaying>
    );
    return { fleet, seen, tab, calls };
}

export const places = [
    { machine: guest, remove: false },
    { machine: host, remove: false },
    { machine: host, remove: true },
];
