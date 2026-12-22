import type { Meter, Weigher } from '../../../internal/application/gateway/meter.ts';
import type { Load } from '../../../internal/domain/programs.ts';
import type { Reading } from '../../../internal/domain/reading.ts';

// value: a meter held in memory: what each machine reads, by its name. A machine it does not know says nothing.
export function fake(
    readings: ReadonlyMap<string, Reading>,
    load?: () => Promise<Load>,
): Meter & Weigher {
    return {
        programs: async () => {
            if (load === undefined) {
                throw new Error('the machine says nothing of its programs');
            }
            return await load();
        },
        read: async (_context, machine) => {
            const reading = readings.get(machine.name());
            if (reading === undefined) {
                throw new Error('the machine says nothing of its work');
            }
            return await Promise.resolve(reading);
        },
    };
}
