import { Mode } from '../../../kernel/failure/mode.ts';

// invariant: a CPU count has no storage unit. Keep the public size code when describing it.
export class CpuCount extends Mode {
    override readonly repair = 'use a positive whole number of CPUs, for example `--cpus 2`';
    override readonly when = 'the CPU count must be a positive whole number';
}
