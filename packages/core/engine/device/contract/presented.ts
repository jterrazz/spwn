import { calledBy } from '../../../kernel/call/caller.ts';
import { value, withValue } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Row } from './device.ts';

const presented = Symbol('device.presented');

const admitted = Symbol('device.admitted');

// invariant: the key a far call is asked with is set by the transport, never by a document the caller sent.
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

// invariant: a call a paired device or a machine of this Mac asked is never the owner's at this Mac.
export function askedElsewhere(context: Context): boolean {
    return admittedFor(context) !== undefined || calledBy(context) !== undefined;
}
