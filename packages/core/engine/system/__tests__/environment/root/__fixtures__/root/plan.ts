import { realKernel, rootPlan } from '../../../../../composition.ts';

// invariant: the child of one plan as the shipped program runs it, `internal root-plan`: the engine on its input, its
// answers on its output, ended by its input's end or by a signal; what it failed with is said on its stream of errors,
// and its exit says whether it ended well.
const kernel = realKernel((code) => process.exit(code));

try {
    await rootPlan(kernel);
    kernel.self.exit(0);
} catch (error) {
    process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    kernel.self.exit(1);
}
