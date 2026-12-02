import { held } from '../failure/failure.ts';

// value: the text code an error names what failed by, empty for none.
function codeOf(thrown: Error): string {
    if (!('code' in thrown)) {
        return '';
    }
    const { code } = thrown;
    return typeof code === 'string' ? code : '';
}

// value: the platform's error on I/O: a DOM exception (an abort), or one that names what failed by a text code that
// is not Node's `ERR_`, whose codes name a slip of the code and whose words echo the value it was handed.
function platformError(thrown: Error): boolean {
    const code = codeOf(thrown);
    return thrown instanceof DOMException || (code !== '' && !code.startsWith('ERR_'));
}

// invariant: a panic is what no code threw on purpose: anything that is no error, JavaScript's own error for a slip of
// the code, Node's `ERR_` slips and a failed assertion, whose words echo what they were handed, outside any declared
// failure's chain and not the platform's; an error the platform throws on I/O is a failure the call owes a
// declaration, never Spwn broken.
export function isPanic(thrown: unknown): boolean {
    if (!(thrown instanceof Error)) {
        return true;
    }
    if (held(thrown) !== undefined || platformError(thrown)) {
        return false;
    }
    return (
        codeOf(thrown).startsWith('ERR_') ||
        thrown.name === 'AssertionError' ||
        thrown instanceof TypeError ||
        thrown instanceof RangeError ||
        thrown instanceof ReferenceError ||
        thrown instanceof SyntaxError ||
        thrown instanceof EvalError ||
        thrown instanceof URIError
    );
}
