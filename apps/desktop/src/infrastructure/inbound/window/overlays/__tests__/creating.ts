import { clock, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { later } from './later.ts';

// value: an engine that cannot tell beforehand what a file of its person installs, nor what it gives: the sheet then
// value: only makes the computer.
const UNTOLD = line({ failure: { code: 'machinefile.unread', when: 'the file cannot be read' } });

// value: `slow`, one whose answer on what the file gives a proof tells itself.
export function libraryEngine(name: string, slow = false) {
    const engine = holding();
    const second = Promise.withResolvers<undefined>();
    const files = [{ name, summary: 'A site to try' }];
    const sources = [{ source: 'yours', kinds: [{ kind: 'machinefile', files }] }];
    const fleet = engineFleet({
        acts: actsOf(),
        timer: clock(),
        transport: later((call, input, tell, word) => {
            if (call === 'machines.create' && engine.of(call).length === 1) {
                second.resolve(undefined);
            }
            if (call === 'machines.list') {
                tell(line({ answer: { machines: [] } }));
            } else if (call === 'devices.list') {
                tell(line({ answer: { devices: [] } }));
            } else if (call === 'library.list') {
                tell(line({ answer: { sources } }));
            } else if (call === 'engine.status') {
                tell(line({ answer: { open: true, pid: 12, since: '2026-12-13T10:00:00Z' } }));
            } else if (call === 'machinefile.preview' || (call === 'machinefile.show' && !slow)) {
                tell(UNTOLD);
            }
            return engine.transport(call, input, tell, word);
        }),
    });
    return { engine, fleet, second: second.promise };
}
