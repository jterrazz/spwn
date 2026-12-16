import { hostFailed, noRoom } from '../../contract/modes.ts';
import type { Machine } from './machine.ts';

export function fits(machine: Machine, bytes: number): void {
    const needed = (machine.disk ?? 0) * 1_000_000_000;
    if (!Number.isSafeInteger(needed) || needed <= 0 || !Number.isSafeInteger(bytes) || bytes < 0) {
        throw hostFailed.of(machine.name);
    }
    if (needed > bytes) {
        throw noRoom.of(`${machine.name}: ${String(needed - bytes)} bytes missing`);
    }
}
