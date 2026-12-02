import { kernelCases } from '@spwn/specs/systems/kernel';

import { runKernelCaseHere } from '../real/__setup__/real.ts';

// invariant: the program `apart.ts` starts for one case, named by its path: it runs the case here, in the environment
// it was started with, and writes its disagreements, as JSON, to its output.
const path = process.argv[2] ?? '';
const verb = path.split('/cases/')[1]?.split('/')[0] ?? '';
const laid = kernelCases([verb]).find((each) => each.path === path);
process.stdout.write(
    JSON.stringify(
        laid === undefined ? [`${path}: no kernel case`] : await runKernelCaseHere(laid),
    ),
);
