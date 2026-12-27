import { FailureError } from '../../../../kernel/failure/failure.ts';
import { kept } from '../../../../kernel/secret/screen.ts';

// value: a failure as a person reads it in a finding: its sentence, what it is about, then why, a cause that is a
// failure itself told by its own sentence, and never by its code. Every word a tool or a caller wrote is screened.
export function sentence(error: unknown): string {
    if (!(error instanceof FailureError)) {
        return kept(error instanceof Error ? error.message : String(error));
    }
    let said = error.mode.when;
    if (error.subject !== '') {
        said += `: ${kept(error.subject)}`;
    }
    const cause = error.unwrap();
    if (cause !== undefined) {
        said += `: ${sentence(cause)}`;
    }
    return said;
}
