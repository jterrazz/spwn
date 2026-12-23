import { Mode } from '../failure/mode.ts';
import type { Carried } from './carried.ts';

// value: a refusal another program said: its words are kept as it said them, with the name of that program in them.
export class Heard extends Mode {
    override readonly repair: string;
    override readonly when: string;

    constructor(carried: Carried) {
        super(carried);
        this.repair = carried.repair;
        this.when = carried.when;
    }
}
