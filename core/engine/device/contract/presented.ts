import { value, withValue } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Row } from './device.ts';

const presented = Symbol('device.presented');

const admitted = Symbol('device.admitted');

// invariant: the key a far call is asked with is set by the transport that read it, never by a document the caller
// sent: the link proves the peer holds the key, then hands the call this context.
export function presenting(context: Context, line: string): Context {
    return withValue(context, presented, line);
}

export function presentedBy(context: Context): string | undefined {
    const line = value(context, presented);
    return typeof line === 'string' ? line : undefined;
}

// value: the device a far call was admitted for, by the name this Mac gave it, as the call that answers reads it.
export function admitting(context: Context, device: Row): Context {
    return withValue(context, admitted, device);
}

function isRow(held: unknown): held is Row {
    return typeof held === 'object' && held !== null && 'name' in held && 'fingerprint' in held;
}

export function admittedFor(context: Context): Row | undefined {
    const device = value(context, admitted);
    return isRow(device) ? device : undefined;
}
