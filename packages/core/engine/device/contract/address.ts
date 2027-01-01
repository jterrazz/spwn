import type { Plans, Reads } from '../../../kernel/call/call.ts';
import { mismatch } from '../../../kernel/confirmation/confirmation.ts';
import {
    Document,
    label,
    nonEmpty,
    object,
    required,
    string,
    wire,
} from '../../../kernel/schema/schema.ts';
import {
    badName,
    badTarget,
    changed,
    doorClosed,
    duplicate,
    rolledBack,
    unaddressed,
    unattended,
    unknown,
    unreached,
} from './modes.ts';

export type Address = { readonly name: string; readonly target: string };
export type Reached = {
    readonly name: string;
    readonly at: string;
    readonly answers: boolean;
    readonly build?: string;
    readonly says?: string;
};
export const address = wire.document('Address', { name: wire.text(), target: wire.text() });
const word = string(nonEmpty());
export const addressOf = new Document({
    address: 'packages/core/engine/device/README.md',
    kind: 'device-address',
    root: object('an address', 'A Mac reached through SSH.', {
        name: required(word, 'the local name', label),
        target: required(word, 'the SSH host', label),
    }),
});
const linkInput = {
    name: { how: 'argument', help: 'the name this Mac gives the other Mac' },
} as const;
const reachInput = { device: { how: 'argument', help: 'the name of a linked Mac' } } as const;
export const link: Plans<typeof linkInput, Address> = {
    answers: address,
    confirm: ({ name }) => ({
        consequence: `connect to the other Mac over SSH and remember ${name} here as the way to it`,
    }),
    errors: [
        badName,
        duplicate,
        doorClosed,
        badTarget,
        changed,
        mismatch,
        unattended,
        unreached,
        rolledBack,
    ],
    example: 'devices link mini',
    inputs: linkInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'devices.link',
    scope: 'never',
    summary: 'Reach the Mac named by device-target over SSH and remember it here.',
};
export const reach: Reads<typeof reachInput, Reached> = {
    answers: wire.document('Reached', {
        name: wire.text(),
        answers: wire.bool(),
        at: wire.text(),
        build: wire.sometimes(wire.text()),
        says: wire.sometimes(wire.text()),
    }),
    errors: [unknown, unaddressed, doorClosed, badTarget, rolledBack],
    example: 'devices reach mini',
    inputs: reachInput,
    mark: 'reads',
    name: 'devices.reach',
    scope: 'never',
    summary: 'Try a linked Mac now and show whether its engine answers.',
};
