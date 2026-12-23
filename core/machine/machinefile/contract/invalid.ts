import { Restated } from '../../../kernel/failure/restated.ts';
import { invalid } from './modes.ts';

// value: the same refusal with the repair of what caused it, when that is something else than how a key is written.
export class InvalidFor extends Restated {
    constructor(repair: string) {
        super(invalid, { repair });
    }
}
