import { app } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { alreadyGranted, noPermission, notOpened } from '../../contract/permissions.ts';
import type {
    Asked,
    Permissions as Listed,
    PermissionInput,
    Permission as Row,
    TellInput,
} from '../../contract/permissions.ts';
import {
    asks,
    granted,
    named,
    notAsked,
    notifications,
    notRead,
    program,
    readByWindow,
    said,
    unread,
} from '../domain/permission.ts';
import type { Permission, State } from '../domain/permission.ts';
import type { Hears, Settings, Told } from './gateway/gateway.ts';

// value: a row of the list, its keys in the order the wire writes them, a reason and a label left out when empty.
function row(permission: Permission, state: State, why: string): Row {
    const label = asks(state);
    return {
        name: permission.name,
        reason: permission.reason,
        required: permission.required,
        place: permission.place,
        state,
        ...(why === '' ? {} : { unread: why }),
        ...(label === '' ? {} : { ask: label }),
    };
}

export class Permissions {
    readonly #settings: Settings;
    readonly #told: Told;

    constructor(given: { readonly settings: Settings; readonly told: Told }) {
        this.#settings = given.settings;
        this.#told = given.told;
    }

    // invariant: a row is what the window told of a permission, by its name, and nothing else: a permission no process
    // can read before it asks is what the window's last ask of it found, once it told one; a word that is none of the
    // four, a permission it said nothing of and a tell that failed are each not read, with the reason. Each row says the button that asks for it. Nothing is asked of
    // macOS to list them.
    async list(context: Context): Promise<Listed> {
        const told = await this.#told
            .told(context)
            .then((words) => words)
            .catch(() => undefined);
        return {
            permissions: program.map((permission) => {
                const state = told === undefined ? notRead : said(told.get(permission.name) ?? '');
                if (state !== notRead) {
                    return row(permission, state, '');
                }
                const fails = told === undefined && permission.reader === readByWindow;
                return row(
                    permission,
                    state,
                    fails ? `what the window of ${app} told could not be read` : unread(permission),
                );
            }),
        };
    }

    // invariant: a tell replaces what the window told whole, each permission by the name the list gives it, one it left
    // out or told in the empty word absent; nothing is judged here, so a word that is none of the four reads as not read
    // by the list, never as granted. It runs nothing and answers the list as it reads after it.
    async tell(context: Context, input: TellInput, hears: Hears): Promise<Listed> {
        const words = new Map(
            [
                ['Local Network', input['local-network']],
                ['Open at login', input.login],
                ['Notifications', input.notifications],
                ['Touch ID', input['touch-id']],
            ].filter((one): one is [string, string] => typeof one[1] === 'string' && one[1] !== ''),
        );
        hears.tell(words);
        return await this.list(context);
    }

    // invariant: macOS can accept a settings URL and show only the parent pane. Give directions without
    // claiming which pane appeared or that the owner granted access.
    async ask(context: Context, input: PermissionInput): Promise<Asked> {
        const permission = named(input.permission);
        if (permission === undefined) {
            throw noPermission.of(input.permission);
        }
        const listed = await this.list(context);
        if (
            listed.permissions.some((one) => one.name === permission.name && one.state === granted)
        ) {
            throw alreadyGranted.of(input.permission);
        }
        // invariant: the list of Notifications holds an app only once macOS asked its owner, which the app alone can have
        // it do, so a list without Spwn is never opened.
        const unasked = listed.permissions.some(
            (one) => one.name === permission.name && one.state === notAsked,
        );
        if (unasked && permission.name === notifications) {
            return {
                permission: permission.name,
                says: `macOS has not asked yet, so its list does not hold ${app}: open ${app}, then Settings, and press Allow beside ${notifications}.`,
            };
        }
        await this.#settings.open(context, permission.pane).catch((error: unknown) => {
            throw notOpened.because(permission.place, error);
        });
        return {
            permission: permission.name,
            says: `In System Settings, check ${permission.place} for ${app}.`,
        };
    }
}
