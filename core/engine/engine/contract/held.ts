import { Restated } from '../../../kernel/failure/restated.ts';
import { busy } from './status.ts';

// value: a machine or an image held by another act past the bound a call waits: the engine itself takes calls, so the
// refusal is `busy` in words of that machine alone, the subject saying which act holds it and since when.
export const held = new Restated(busy, {
    repair: 'wait until that act ends, or stop it: Ctrl-C in the terminal it runs in, or Cancel on its machine in the app',
    when: 'another act holds the machine or the image named',
});
