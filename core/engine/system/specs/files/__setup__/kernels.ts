import { kernels } from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';
import type { Name } from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';

export {
    kernels,
    open,
} from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';
export type {
    Machines,
    Name,
} from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';

const holders = [
    ['testTheDoorHoldsFilesAsTheContractSays', false],
    ['testTheFakeHoldsFilesAsAFolderDoes', true],
] as const;

// invariant: the files contract is held by the door on every kernel this host holds it to, and by the port's fake,
// which is the emulated kernel, on the emulated kernels alone: a case of the contract runs once for each row, under the
// title of the Go test the row answers for, and answers as the real folder does.
export function held(marked: boolean): readonly (readonly [string, Name])[] {
    return holders.flatMap(([title, emulatedOnly]) =>
        kernels(marked)
            .filter(([name]) => !emulatedOnly || name !== 'real')
            .map(([name]) => [title, name] as const),
    );
}
