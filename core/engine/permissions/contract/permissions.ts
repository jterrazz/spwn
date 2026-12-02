import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: one consent the program asks of the Mac it runs on, as a row of the Permissions page draws it: its name, the
// one `permissions ask` takes; why it is asked; whether a part of the work stops without it; the place of System
// Settings where it is given, in the words the settings show; how it stands, `granted`, `missing`, `not-asked` or
// `not-read` and never another word; while it is not read why; and the label of the button that asks for it, `Ask`
// while macOS never asked, `Open System Settings` otherwise, and none once granted.
export type Permission = {
    readonly ask?: string;
    readonly name: string;
    readonly place: string;
    readonly reason: string;
    readonly required: boolean;
    readonly state: string;
    readonly unread?: string;
};

const permission = wire.document('Permission', {
    name: wire.text(),
    reason: wire.text(),
    required: wire.bool(),
    place: wire.text(),
    state: wire.text(),
    unread: wire.sometimes(wire.text()),
    ask: wire.sometimes(wire.text()),
});

// value: the permissions of this Mac, in the order the Permissions page draws them.
export type Permissions = { readonly permissions: readonly Permission[] };

const permissions = wire.document('Permissions', { permissions: wire.list(permission) });

// value: a permission that was asked for: the place of the settings that is now open, where its owner gives it.
export type Asked = { readonly permission: string; readonly says: string };

const asked = wire.document('Asked', { permission: wire.text(), says: wire.text() });

const noInput = {} as const;

const permissionInput = {
    permission: { help: 'the permission, by the name permissions list gives it', how: 'argument' },
} as const;

export type PermissionInput = InputOf<typeof permissionInput>;

export const noPermission = new Mode({
    code: 'permissions.no-permission',
    repair: 'run `permissions list` to read the names',
    type: notFound,
    when: 'the program asks this Mac for no permission of that name',
});

export const alreadyGranted = new Mode({
    code: 'permissions.already-granted',
    repair: 'nothing to do: `permissions list` shows it granted',
    type: refused,
    when: 'this Mac gives the permission already',
});

export const notOpened = new Mode({
    code: 'permissions.not-opened',
    repair: 'open System Settings yourself, on the place `permissions list` names, and give it there',
    type: failed,
    when: 'System Settings did not open on the place where the permission is given',
});

export const list: Reads<typeof noInput, Permissions> = {
    answers: permissions,
    errors: [],
    example: 'permissions list',
    inputs: noInput,
    mark: 'reads',
    name: 'permissions.list',
    summary:
        'List the permissions the program asks of this Mac: why each, whether it is required, how it stands.',
};

// invariant: asking changes nothing of a machine: it shows the owner a pane of this Mac's settings and gives nothing,
// so it is marked as the oracle marks it, acting on no machine.
export const ask: Reads<typeof permissionInput, Asked> = {
    answers: asked,
    errors: [noPermission, alreadyGranted, notOpened],
    example: 'permissions ask "Local Network"',
    inputs: permissionInput,
    mark: 'reads',
    name: 'permissions.ask',
    summary:
        'Ask this Mac for a permission: open the place of System Settings where its owner gives it.',
};
