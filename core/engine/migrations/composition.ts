import { createHash } from 'node:crypto';

import { marshal } from '../../kernel/call/json.ts';
import type { Store } from '../../kernel/record/record.ts';
import { wireShape } from '../../kernel/schema/schema.ts';
import type { Described } from '../../kernel/schema/schema.ts';
import type { Step } from '../memory/contract/memory.ts';
import { owed } from './internal/domain/chain.ts';

function unchanged(): void {
    return undefined;
}

// value: the chain, in order, from a memory that starts empty. The journal starts empty too, since nothing of the
// released program is read.
const steps: readonly Step[] = [
    {
        change: unchanged,
        number: 1,
        says: 'the switches of the extensions are kept, one row per machine and extension turned by its owner',
        shapes: { 'extensions.switches': '576b7bc137905e75' },
    },
    {
        change: unchanged,
        number: 2,
        says: 'the journal is kept, and starts empty',
        shapes: { 'journal.lines': '2c7cc6bb1f1dffb7' },
    },
    {
        change: unchanged,
        number: 3,
        says: 'the book of the devices this Mac lets in is kept, one document whose head the keychain holds',
        shapes: { 'device.book': 'a4459e1519e5737f' },
    },
    {
        change: unchanged,
        number: 4,
        says: 'the shared sources this Mac follows are kept, one row per source, and start empty',
        shapes: { 'sources.followed': '121dd8e067edb0e9' },
    },
    {
        change: unchanged,
        number: 5,
        says: 'the book of the vault is kept: the name, the kind and the grants of each secret, never its value',
        shapes: { 'vault.book': '30f99555e48e447d' },
    },
    {
        change: unchanged,
        number: 6,
        says: 'what each device tried through the link is kept, one row per key, and starts empty',
        shapes: { 'findings.tried': '858df6d66f7bb583' },
    },
    {
        change: unchanged,
        number: 7,
        says: 'the machines the engine made are kept, one record each, the fact that Spwn made them',
        shapes: { 'machine.machines': '5dab04f162318214' },
    },
    {
        change: unchanged,
        number: 8,
        says: 'the needs the owner cleared at this Mac are kept, one row per need, and start empty',
        shapes: { 'findings.cleared': '5c47b53a48075619' },
    },
    {
        change: unchanged,
        number: 9,
        says: 'the install records of the plugins are kept, one row per plugin and machine with the source each install ran, and start empty',
        shapes: { 'plugins.installs': '176db5e4db9a5c51' },
    },
    {
        change: unchanged,
        number: 10,
        says: 'the name of this Mac spwn init gave is kept, one record, and starts empty',
        shapes: { 'setup.name': 'a745579dd5ffe8f3' },
    },
    {
        change: unchanged,
        number: 11,
        says: "an install record may be a script's, which keeps the digest of the body it fetched; every record kept before reads as it was",
        shapes: { 'plugins.installs': '8f31412d52640ae8' },
    },
    {
        change: unchanged,
        number: 12,
        says: 'the images the engine fetched are kept, one record each, with the digest each was fetched by',
        shapes: { 'machine.images': '00f09651182067bf' },
    },
    {
        change: unchanged,
        number: 13,
        says: 'a machine the engine made names the folders of the home it shares, none in a record that says none',
        shapes: { 'machine.machines': '0f8d4df959425b2f' },
    },
    {
        change: unchanged,
        number: 14,
        says: 'a machine the engine made pins the host key its first lockdown printed, none in a record never locked down',
        shapes: { 'machine.machines': 'e42391cc7208944b' },
    },
    {
        change: unchanged,
        number: 15,
        says: 'an image may be built here, from a Machinefile named by its Library name or its path, whose digest and system its record keeps; every record of an image fetched reads as it was',
        shapes: { 'machine.images': 'ec72e05e0c26121e' },
    },
    {
        change: unchanged,
        number: 16,
        says: 'a machine the engine made may say the name a rename under way gives it, none in a record no rename moves',
        shapes: { 'machine.machines': 'f8d2ddedcfa4f2cb' },
    },
    {
        change: unchanged,
        number: 17,
        says: 'a clear may name the Mac, the machine and the check of its need, which a rename of the machine carries it by; a clear kept before names none, and reads as it was',
        shapes: { 'findings.cleared': 'a967e38637c2147a' },
    },
];

// value: the steps the memory runs when the engine opens it.
export function chain(): readonly Step[] {
    return steps;
}

// value: the print of one shape: its description as the oracle writes it as data, hashed, so two shapes print the
// same only when they are the same.
export function print(document: Described): string {
    const written = marshal(wireShape(document.describe(), 'null'));
    return createHash('sha256').update(written).digest('hex').slice(0, 16);
}

// invariant: a kept store's shape with no step refuses the program when it is composed, never at the opening.
export function check(stores: readonly Store[]): void {
    owed(stores, steps, print);
}
