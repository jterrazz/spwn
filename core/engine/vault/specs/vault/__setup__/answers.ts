import type { Listing, Removed, Row } from '../../../contract/vault.ts';

function isTexts(held: unknown): held is readonly string[] {
    return Array.isArray(held) && held.every((one) => typeof one === 'string');
}

function isRow(held: unknown): held is Row {
    return (
        typeof held === 'object' &&
        held !== null &&
        'name' in held &&
        typeof held.name === 'string' &&
        'kind' in held &&
        typeof held.kind === 'string' &&
        'added' in held &&
        typeof held.added === 'string' &&
        'granted' in held &&
        isTexts(held.granted)
    );
}

export function assertRow(held: unknown): asserts held is Row {
    if (!isRow(held)) {
        throw new TypeError(`not a row of the vault: ${JSON.stringify(held)}`);
    }
}

export function assertListing(held: unknown): asserts held is Listing {
    if (
        typeof held !== 'object' ||
        held === null ||
        !('secrets' in held) ||
        !Array.isArray(held.secrets) ||
        !held.secrets.every(isRow)
    ) {
        throw new TypeError(`not a listing of the vault: ${JSON.stringify(held)}`);
    }
}

export function assertRemoved(held: unknown): asserts held is Removed {
    if (
        typeof held !== 'object' ||
        held === null ||
        !('name' in held) ||
        typeof held.name !== 'string' ||
        !('ended' in held) ||
        !isTexts(held.ended)
    ) {
        throw new TypeError(`not a removal of the vault: ${JSON.stringify(held)}`);
    }
}
