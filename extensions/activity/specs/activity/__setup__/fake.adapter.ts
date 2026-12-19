import type { Meter } from '../../../internal/application/gateway/meter.ts';
import type { Reading } from '../../../internal/domain/reading.ts';

// value: a meter held in memory: what each machine reads, by its name. A machine it does not know says nothing.
export function fake(readings: ReadonlyMap<string, Reading>): Meter {
    return {
        read: async (_context, machine) => {
            const reading = readings.get(machine.name());
            if (reading === undefined) {
                throw new Error('the machine says nothing of its work');
            }
            return await Promise.resolve(reading);
        },
    };
}
