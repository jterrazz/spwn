import { clock, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { later } from './later.ts';

export function libraryEngine(name: string) {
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
            }
            return engine.transport(call, input, tell, word);
        }),
    });
    return { engine, fleet, second: second.promise };
}
