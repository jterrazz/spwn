import { realKernel } from '@spwn/core/engine/system';

import { declared } from '../../../app/engine/declared.ts';

// invariant: the kernel the readers of the port's declarations are handed throws where a process would end: a reader
// never ends the run that asked it, so a proof that reads the declarations is always judged (read finding 8).
export const readersKernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the name of every call the engine the port serves declares, read over the readers' kernel.
export function declaredCalls(): ReadonlySet<string> {
    return new Set(declared(readersKernel).map((handler) => handler.meta().name));
}
