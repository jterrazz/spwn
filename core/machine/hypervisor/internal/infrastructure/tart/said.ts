import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Seen } from '../../../../../engine/system/contract/files.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { full, missing, running } from '../../../contract/modes.ts';

// value: what was seen of a file that is not there.
export const nothing: Seen = { sum: '', there: false };

// value: a name as Go's `%q` writes a plain one: between double quotes.
export function quoted(name: string): string {
    return JSON.stringify(name);
}

// value: a context that keeps the values of its parent and is never ended, so what runs on it outlives its caller.
export function withoutCancel(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// value: whether a failure says a file or a folder is not there.
export function absent(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

function words(said: unknown): string {
    return said instanceof Error ? said.message : String(said);
}

// value: a failure as an error, the one it is or one that says it.
export function thrown(said: unknown): Error {
    return said instanceof Error ? said : new Error(words(said));
}

// value: a failure joined to the one its cleanup met, the first kept as the cause a caller reads.
export function joined(first: unknown, second: unknown): Error {
    if (second === undefined) {
        return thrown(first);
    }
    return new Error(`${words(first)}\n${words(second)}`, { cause: first });
}

// value: what a run of `tart` that ended badly says: a guest not there, a running guest a delete refused, a Mac that
// runs all the macOS guests macOS lets it, whose names `tart` may add and nobody is told, or its own words.
export function refusal(name: string, verb: string, ran: Ran): Error {
    const said = ran.errors.trim();
    if (name !== '' && said.includes('does not exist')) {
        return missing.of(name);
    }
    if (name !== '' && verb === 'delete' && said === `VM ${quoted(name)} is running`) {
        return running.of(name);
    }
    if (verb === 'run' && said.includes('The number of VMs exceeds the system limit')) {
        return full.of(name);
    }
    return new Error(`tart ${verb}: ${said}`);
}
