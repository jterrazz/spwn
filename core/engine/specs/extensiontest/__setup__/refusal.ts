import { held } from '../../../../kernel/failure/failure.ts';

// value: what a call of an extension refused, in the words of the failure it declared, `answered` when it answered,
// and `undeclared` when it failed with no declared failure. The words are read through the kernel, so a proof that runs
// on the emulator may await it.
export async function refusal(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return 'answered';
    } catch (error) {
        return held(error)?.message ?? 'undeclared';
    }
}
