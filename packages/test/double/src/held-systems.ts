import { holdingOf } from './attested.ts';
import type { Folder } from './data.ts';
import { macOS as bareMacOS, ubuntu as bareUbuntu } from './systems.ts';
import type { System } from './systems.ts';

export { grounds } from './systems.ts';

// value: the systems a proof boots, their answers held to what the package's data, handed in, says real runs attested.

export function ubuntu(data: Folder): System {
    return bareUbuntu().heldTo(holdingOf(data));
}

export function macOS(data: Folder): System {
    return bareMacOS().heldTo(holdingOf(data));
}
