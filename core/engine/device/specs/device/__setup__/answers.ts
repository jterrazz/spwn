import type { Forgot, Listing, Row, Shown } from '../../../contract/device.ts';

function isDocument(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}

function isRow(value: unknown): value is Row {
    return (
        isDocument(value) &&
        'name' in value &&
        'fingerprint' in value &&
        'channels' in value &&
        'paired' in value
    );
}

function isListing(value: unknown): value is Listing {
    return (
        isDocument(value) &&
        'fingerprint' in value &&
        'devices' in value &&
        'broken' in value &&
        'changed' in value &&
        'unchecked' in value
    );
}

function isShown(value: unknown): value is Shown {
    return isRow(value) && 'this' in value;
}

function isForgot(value: unknown): value is Forgot {
    return isDocument(value) && 'name' in value;
}

// value: an answer held to the shape its call declares, so a proof reads it with no cast.
export function assertRow(value: unknown): asserts value is Row {
    if (!isRow(value)) {
        throw new Error('the answer is no row');
    }
}

export function assertListing(value: unknown): asserts value is Listing {
    if (!isListing(value)) {
        throw new Error('the answer is no listing');
    }
}

export function assertShown(value: unknown): asserts value is Shown {
    if (!isShown(value)) {
        throw new Error('the answer shows no device');
    }
}

export function assertForgot(value: unknown): asserts value is Forgot {
    if (!isForgot(value)) {
        throw new Error('the answer forgot no device');
    }
}

// value: a stored line of the oracle's fixture, and a book as the memory wrote it, each held to its shape.
export type Answered = {
    readonly line: string;
    readonly oracle: string;
    readonly ssh: string;
    readonly why: string;
};

function isAnswered(value: unknown): value is Answered {
    return (
        isDocument(value) &&
        'line' in value &&
        'oracle' in value &&
        'ssh' in value &&
        'why' in value
    );
}

export function answeredOf(text: string): readonly Answered[] {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed) || !parsed.every((one: unknown) => isAnswered(one))) {
        throw new Error('the fixture holds no list of answers');
    }
    return parsed;
}

export type Stored = { readonly devices: unknown; readonly generation: string };

export function storedOf(text: string): Stored {
    const parsed: unknown = JSON.parse(text);
    if (
        !isDocument(parsed) ||
        !('generation' in parsed) ||
        typeof parsed.generation !== 'string' ||
        !('devices' in parsed)
    ) {
        throw new Error('the memory holds no book');
    }
    return { devices: parsed.devices, generation: parsed.generation };
}
