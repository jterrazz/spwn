import type { realKernel, Signatures } from '@spwn/core/engine/system';
import { id } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

type Kernel = ReturnType<typeof realKernel>;

// value: the longest one signature is waited for, in milliseconds.
const patience = 30_000;

// value: who reads a signature, the kernel whose clock its wait is held to, and whether one was already waited for in vain.
export type Reader = {
    readonly kernel: Kernel;
    silent: boolean;
    readonly signatures: Pick<Signatures, 'identifier'>;
};

// value: the identifier an app is validly signed as; nothing when its signature does not hold, cannot be read or is
// not answered in time, which proves nothing. Only a call that was ended fails here. A reader that let one wait run out
// is not asked again by this process, so a whole uninstall waits once; what it did answer is never kept.
export async function identifierOf(
    reader: Reader,
    context: Context,
    path: string,
): Promise<string | undefined> {
    if (reader.silent) {
        return undefined;
    }
    const {
        kernel: { clock },
        signatures,
    } = reader;
    const [reading, end] = withCancel(context);
    const waited = new AbortController();
    const late = async (): Promise<undefined> => {
        await clock.timer(clock.now() + patience, waited.signal);
        reader.silent ||= !waited.signal.aborted;
        return undefined;
    };
    try {
        return await Promise.race([signatures.identifier(reading, path), late()]);
    } catch (error) {
        if (context.signal.aborted) {
            throw error;
        }
        return undefined;
    } finally {
        waited.abort();
        end();
    }
}

// value: the paths that hold a copy of the app that runs: a folder that is not that app by another name, and that no
// other program validly signed.
export async function copiesIn(
    reader: Reader,
    context: Context,
    paths: readonly string[],
    running: string,
): Promise<string[]> {
    const { boot } = reader.kernel;
    const copied = async (path: string): Promise<boolean> => {
        const told = await boot.lstat(path);
        const led = await boot.realpath(path);
        return (
            'value' in told &&
            told.value.kind === 'folder' &&
            !('value' in led && led.value === running) &&
            [id, undefined].includes(await identifierOf(reader, context, path))
        );
    };
    const found = await Promise.all(paths.map(copied));
    return paths.filter((_, one) => found[one] === true);
}
