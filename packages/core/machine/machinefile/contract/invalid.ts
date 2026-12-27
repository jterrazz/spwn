import { Mode } from '../../../kernel/failure/mode.ts';
import { invalid } from './modes.ts';

// value: the same refusal with the repair of what caused it, when that is something else than how a key is written. The
// repair is already said by the program that runs and holds what a file names, so it is kept as it is.
export class InvalidFor extends Mode {
    override readonly repair: string;

    constructor(repair: string) {
        super(invalid);
        this.repair = repair;
    }
}
