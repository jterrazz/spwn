import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import {
    clock,
    FLEET,
    holding,
    line,
    lined,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import type { TabModule } from '../../../shell/modules.ts';

// value: the instant the fixture and the measure are drawn at.
export const NOW = Date.parse('2026-12-13T10:00:00Z');

export function fleetOf(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({
        timer: { after: () => () => undefined, now: () => new Date(NOW) },
        variant,
    });
}

// value: the value a read answers at once, which the fixture always does.
export function once<T>(follow: Follow<T>): T {
    let got: T | undefined;
    const stop = follow((read) => {
        if (read.kind === 'read') {
            got = read.value;
        }
    });
    stop();
    if (got === undefined) {
        throw new Error('the fixture answers every read at once');
    }
    return got;
}

function Body({ machine }: { readonly machine: string }) {
    return <p>{`the tab of ${machine}`}</p>;
}

// value: the tabs later lots register, as stand-ins: the Machinefile and a device's Machines, then each extension the
// value: demo lists, so that the bar can be proved before those lots land.
export const STAND_INS: readonly TabModule[] = [
    { applies: () => true, id: 'machinefile', kind: 'core', Tab: Body },
    { applies: (one) => one.device, id: 'machines', kind: 'core', Tab: Body },
    ...['passwords', 'accounts', 'usage', 'storage', 'network', 'servers'].map((id): TabModule => ({
        applies: () => true,
        id,
        kind: 'extension',
        Tab: Body,
    })),
    ...['awake', 'virtual'].map((id): TabModule => ({
        applies: (one) => one.device,
        id,
        kind: 'extension',
        Tab: Body,
    })),
];

const UNPLUGGED = line({
    failure: { code: 'machine.no-hypervisor', type: 'refused', when: 'the host is unplugged' },
});

export function delayed() {
    const engine = holding();
    const listeners = new Set<(shown: boolean) => void>();
    let visible = true;
    const show = (next: boolean): void => {
        visible = next;
        for (const change of listeners) {
            change(visible);
        }
    };
    const steps = ['apps', 'settings'].map((key) => ({ key, does: key }));
    const answer = (): void => {
        engine
            .of('machines.watch')
            .at(-1)
            ?.tell(line({ each: FLEET }));
    };
    const refuse = (): void => {
        engine.of('machines.watch').at(-1)?.tell(UNPLUGGED);
    };
    const fleet = engineFleet({
        timer: clock(),
        transport: lined((call, input, tell, word) => {
            const close = engine.transport(call, input, tell, word);
            if (call === 'machines.watch' && engine.of(call).length === 1) {
                answer();
            }
            if (call === 'machinefile.list') {
                tell(
                    line({
                        answer: { files: [{ file: 'dev', matches: false, source: 'project' }] },
                    }),
                );
            }
            if (call === 'machinefile.plan') {
                tell(line({ answer: { digest: 'unchanged', steps } }));
            }
            return close;
        }),
        visibility: {
            current: () => visible,
            listen: (change) => {
                listeners.add(change);
                return () => {
                    listeners.delete(change);
                };
            },
        },
    });
    return { answer, engine, fleet, refuse, show };
}
