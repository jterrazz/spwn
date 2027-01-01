import type { Context } from '../../../../kernel/confirmation/context.ts';
import { overMac } from '../../contract/modes.ts';
import type { Size } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';

const aGigabyte = 1024;

function memoryOf(megabytes: number): string {
    return megabytes % aGigabyte === 0
        ? `${String(megabytes / aGigabyte)}G`
        : `${String(megabytes)}M`;
}

// invariant: no machine is made with more processors or more memory than the Mac that runs it has, since none such
// starts: what is possible, and no quota. The refusal names the bound; one this Mac does not say refuses nothing.
export async function bounded(
    host: Pick<Host, 'memory' | 'processors'>,
    context: Context,
    { cpus, memory }: Pick<Size, 'cpus' | 'memory'>,
): Promise<void> {
    const has = cpus === 0 ? undefined : await host.processors?.(context);
    if (has !== undefined && cpus > has) {
        throw overMac.of(`${String(cpus)} processors asked, this Mac has ${String(has)}`);
    }
    const holds = memory === 0 ? undefined : await host.memory?.(context);
    if (holds !== undefined && memory > holds) {
        throw overMac.of(`${memoryOf(memory)} of memory asked, this Mac has ${memoryOf(holds)}`);
    }
}
