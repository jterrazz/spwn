import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Marker, Lockdown as Port } from '../../contract/hypervisor.ts';

// value: how a fake lockdown ends: its marker read back, run with no marker left, left behind the Mac as its disk took
// nothing, or cut before it locked.
export type Outcome = 'cut' | 'locks' | 'stays' | 'unmarked';

// value: a lockdown held in memory, which ends as it was told and says each address it was run at.
export class Lockdown implements Port {
    readonly ends: Outcome;
    readonly #asked: string[] = [];

    constructor(ends: Outcome = 'locks') {
        this.ends = ends;
    }

    async lock(_context: Context, guest: string, address: string): Promise<Marker> {
        this.#asked.push(`${guest} at ${address}`);
        if (this.ends === 'cut') {
            throw new Error('the dial was cut before the lockdown ended');
        }
        return await Promise.resolve({
            read: this.ends === 'locks',
            ...(this.ends === 'stays' && { stays: true }),
        });
    }

    asked(): readonly string[] {
        return [...this.#asked];
    }
}
