import type { Kernel } from './contract/kernel.ts';
import type { System } from './contract/local.ts';
import { opened } from './internal/infrastructure/local/local.ts';

export { realKernel } from './internal/infrastructure/local/kernel.ts';
export type { Ending } from './internal/infrastructure/local/kernel.ts';

// invariant: the system is built over the kernel it is handed, and the one kernel this brick ships is the real one:
// the folders of the state judged and the door loaded from them, by the local adapter alone. A shipped program names
// the real kernel at its composition root, handing it the way its process ends; nothing chooses another at run time.
export function createSystem(kernel: Kernel): System {
    return { opened: async (state, home) => await opened(kernel, state, home) };
}
