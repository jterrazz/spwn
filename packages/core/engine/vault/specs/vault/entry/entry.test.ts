import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
    withCancel,
} from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { signIns } from '../../../__tests__/vault/field.ts';
import { Keys, unread } from '../../../__tests__/vault/keychain-door.adapter.ts';
import { Keychain } from '../../../__tests__/vault/keychain.adapter.ts';
import { ask, clock, code, list, newMac, signedIn, typed } from '../../../__tests__/vault/mac.ts';
import { compose, keychainFile, typedIn } from '../../../composition.ts';

const decoder = new TextDecoder();
const here = given(background());
const plan = planning(here);
const add = 'vault.add';
const name = 'deploy-token';
const github = { name, 'from-sign-in': 'github' };

describe('entry', () => {
    test('a plan refuses absent entry and unsupported sign-ins without asking for values', async () => {
        // Given - a build with no inputs and one supporting just GitHub
        const none = compose({ clock, keychain: new Keychain(), shelf: inProcess() });
        const mac = newMac();

        // When - each plans an addition it cannot carry out
        const results = [
            await ask(none.calls, plan, add, { name }),
            await ask(none.calls, plan, add, github),
            await ask(mac.vault.calls, plan, add, { name, 'from-sign-in': 'other' }),
        ];

        // Then - every plan refuses before promising a field or a provider
        expect(results.map((result) => code(result.error))).toStrictEqual([
            'vault.no-field',
            'vault.no-sign-in',
            'vault.no-sign-in',
        ]);
        expect([mac.field.reasons, mac.keychain.items()]).toStrictEqual([[], []]);
    });

    test('a remote caller cannot open either local input, even behind the router', async () => {
        // Given - a Mac with both inputs
        const mac = newMac();
        const far = presenting(here, 'ssh-ed25519 AAAA');

        // When - the caller asks directly for plans and additions
        const errors: string[] = [];
        for (const context of [planning(far), far]) {
            for (const input of [{ name }, github]) {
                const result = await ask(mac.vault.calls, context, add, input);
                errors.push(code(result.error));
            }
        }

        // Then - neither input nor storage was reached
        expect(errors).toStrictEqual(errors.map(() => 'vault.far'));
        expect([mac.field.reasons, mac.keychain.items()]).toStrictEqual([[], []]);
    });

    test('an unavailable store refuses even a supported field before showing it', async () => {
        // Given - a local field without a keychain
        const mac = newMac();
        const vault = compose({ clock, field: mac.field, shelf: inProcess() });

        // When - planning and attempting an addition
        const results = [
            await ask(vault.calls, plan, add, { name }),
            await ask(vault.calls, here, add, { name }),
        ];

        // Then - no value was requested
        expect(results.map((result) => code(result.error))).toStrictEqual([
            'vault.no-keychain',
            'vault.no-keychain',
        ]);
        expect(mac.field.reasons).toStrictEqual([]);
    });

    test('an input or storage failure cannot echo arbitrary bytes even through its cause', async () => {
        // Given - doors that throw the value back verbatim
        const secret = 'disposable test phrase 72';
        const fail = async (): Promise<never> => await Promise.reject(new Error(secret));
        const mac = newMac();
        const broken = new Keychain();
        broken.keep = fail;
        const shelf = inProcess();
        const entry = compose({
            clock,
            shelf,
            keychain: mac.keychain,
            field: { available: async () => await Promise.resolve(true), typed: fail },
            signIns: { available: () => true, token: fail },
        });
        const storage = compose({ clock, shelf, field: mac.field, keychain: broken });

        // When - each door fails
        const results = [
            await ask(entry.calls, here, add, { name }),
            await ask(entry.calls, here, add, github),
            await ask(storage.calls, here, add, { name }),
        ];

        // Then - each refusal names the failure alone
        expect(results.map((result) => code(result.error))).toStrictEqual([
            'vault.no-field',
            'vault.no-sign-in',
            'vault.no-keychain',
        ]);
        expect(Bun.inspect(results)).not.toContain(secret);
        const rows = await shelf.all(here);
        expect(rows).toStrictEqual([]);
    });

    test('planning asks for no value, and an addition keeps the bytes of the door alone and overwrites them', async () => {
        // Given - a console whose field hands its bytes over, and a sign-in
        const context = recording(here);
        const requests: string[] = [];
        const bytes = Buffer.from(typed);
        const keychain = new Keychain();
        const shelf = inProcess();
        const vault = compose({
            clock,
            keychain,
            shelf,
            field: typedIn({
                available: async () => await Promise.resolve(true),
                typed: async (reason) => {
                    requests.push(reason);
                    return await Promise.resolve({ value: bytes });
                },
            }),
            signIns: signIns({ github: signedIn }),
        });

        // When - each plan is followed by the corresponding addition
        const inputs = [{ name }, { ...github, name: 'account' }];
        const replies = [];
        for (const input of inputs) {
            replies.push(await ask(vault.calls, planning(context), add, input));
        }
        const before = requests.length;
        for (const input of inputs) {
            replies.push(await ask(vault.calls, context, add, input));
        }
        const listed = await ask(vault.calls, context, 'vault.list', {});
        const rows = await shelf.all(context);
        const documents = rows.map((row) => new TextDecoder().decode(row.document));
        const output = recordedOutput(context);
        const surfaces = JSON.stringify([requests, replies, listed, documents, output]);

        // Then - the owner was asked once, the values are in the keychain alone, and the buffer of the door is zeros
        expect([before, requests]).toStrictEqual([
            0,
            ["the value of deploy-token, kept in this Mac's vault"],
        ]);
        expect(replies.map((reply) => code(reply.error))).toStrictEqual(['', '', '', '']);
        const first = await keychain.open(context, 'vault.deploy-token');
        const second = await keychain.open(context, 'vault.account');
        expect([first, second].map((one) => decoder.decode(one.reveal()))).toStrictEqual(
            [typed, signedIn].map((one) => decoder.decode(one)),
        );
        const leaked = [typed, signedIn].some((value) =>
            surfaces.includes(new TextDecoder().decode(value)),
        );
        expect([bytes.some(Boolean), leaked]).toStrictEqual([false, false]);
    });

    test('a cancelled request discards an answer that arrives late', async () => {
        // Given - the console saves after cancellation
        const [context, cancel] = withCancel(here);
        const bytes = typed.slice();
        const keychain = new Keychain();
        const field = typedIn({
            available: async () => await Promise.resolve(true),
            typed: async () => {
                cancel();
                return await Promise.resolve({ value: bytes });
            },
        });
        const vault = compose({ clock, field, keychain, shelf: inProcess() });

        // When - the input reaches the vault
        const result = await ask(vault.calls, context, add, { name });

        // Then - it was discarded
        expect([code(result.error), bytes.some(Boolean), keychain.items()]).toStrictEqual([
            'vault.no-field',
            false,
            [],
        ]);
    });

    test('an item that appeared while the owner typed is left as it is, and he is told his value was not kept', async () => {
        // Given - a field during which another program lays an item under the name
        const mac = newMac();
        const typing = mac.field.typed.bind(mac.field);
        mac.field.typed = async (context, reason) => {
            await mac.keychain.keep(context, 'vault.deploy-token', hold('theirs', signedIn));
            return await typing(context, reason);
        };

        // When - the owner saves his value
        const { error } = await ask(mac.vault.calls, here, add, { name });
        const item = await mac.keychain.open(here, 'vault.deploy-token');
        const { secrets } = await list(mac);

        // Then - the item is theirs still, and the refusal says it appeared and nothing was kept
        expect([code(error), item.reveal(), secrets]).toStrictEqual([
            'vault.appeared',
            signedIn,
            [],
        ]);
        expect(held(error)?.mode.when).toContain('appeared in the keychain while you typed');
    });

    test('a keychain that did not give back what was typed is no success, and the refusal says how to clear the name', async () => {
        // Given - a keychain that keeps other bytes than those it is handed
        const mac = newMac();
        mac.keychain.losing = true;

        // When - a value is added
        const { error } = await ask(mac.vault.calls, here, add, { name });
        const { secrets } = await list(mac);

        // Then - nothing is named, and the name can be cleared
        expect([code(error), secrets]).toStrictEqual(['vault.no-keychain', []]);
        expect([held(error)?.subject, held(error)?.repair].join(' ')).toMatch(
            /did not give back what was typed.*spwn-next vault remove deploy-token --yes/u,
        );
    });

    test('an item added and not read back is said to be left there, apart from a value that differs, and can be cleared', async () => {
        // Given - a door that takes the value, then cannot read it back
        const door = new Keys();
        const { calls } = compose({
            clock,
            field: newMac().field,
            keychain: keychainFile(door, '/keychains/login.keychain-db'),
            shelf: inProcess(),
        });
        door.add = async (_path, item) => {
            door.items.set(item, typed);
            return await Promise.resolve({ status: unread });
        };

        // When - a value is added, then the repair it names is run
        const { error } = await ask(calls, here, add, { name });
        const left = [...door.items.keys()];
        const cleared = await ask(calls, here, 'vault.remove', { secret: name });

        // Then - the refusal names the item left and its repair, never that the value differs, and the repair clears it
        const said = [held(error)?.subject, held(error)?.repair].join(' ');
        expect([code(error), left]).toStrictEqual(['vault.no-keychain', ['vault.deploy-token']]);
        expect(said).toMatch(
            /could not be read back, so the item vault\.deploy-token is left.*spwn-next vault remove deploy-token --yes/u,
        );
        expect(said).not.toContain('did not give back');
        expect([code(cleared.error), door.items.size]).toStrictEqual(['', 0]);
    });

    test('no copy the vault made of a value is left in clear, whether it was kept, refused or cancelled', async () => {
        // Given - a door that keeps, one that refuses, and one whose request ends while the owner types
        const left: boolean[] = [];
        for (const how of ['kept', 'refused', 'cancelled'] as const) {
            const [context, cancel] = withCancel(here);
            const door = new Keys();
            door.refuses = how === 'refused' ? { add: -34 } : {};
            const value = hold('typed', typed);
            const vault = compose({
                clock,
                field: {
                    available: async () => await Promise.resolve(true),
                    typed: async () => {
                        if (how === 'cancelled') {
                            cancel();
                        }
                        return await Promise.resolve(value);
                    },
                },
                keychain: keychainFile(door, '/keychains/login.keychain-db'),
                shelf: inProcess(),
            });

            // When - the addition ends
            await ask(vault.calls, context, add, { name });
            const handed = door.asked.flatMap((one) =>
                one.value === undefined ? [] : [one.value],
            );
            left.push(!value.empty(), ...handed.map((bytes) => bytes.some(Boolean)));
        }

        // Then - the value held and each copy handed to the door hold nothing
        expect(left).toStrictEqual([false, false, false, false, false]);
    });

    test('a field closed, saved empty, failed or gone since the plan keeps nothing', async () => {
        // Given - a field that is closed, saves nothing, cannot be shown, then fails; and that can go away
        const keychain = new Keychain();
        const shelf = inProcess();
        let available = true;
        const answers = [{ status: -89 }, { value: new Uint8Array() }, { status: -13 }];
        const vault = compose({
            clock,
            shelf,
            keychain,
            field: typedIn({
                available: async () => await Promise.resolve(available),
                typed: async () =>
                    await Promise.resolve(answers.shift() ?? Promise.reject(new Error('gone'))),
            }),
        });

        // When - each is asked for a value, then once the console is gone
        const errors: string[] = [];
        const said: (string | undefined)[] = [];
        for (let at = 0; at < 4; at += 1) {
            const result = await ask(vault.calls, here, add, { name });
            errors.push(code(result.error));
            said.push(held(result.error)?.mode.when);
        }
        available = false;
        const gone = await ask(vault.calls, plan, add, { name });

        // Then - a field closed is nothing typed, any other refusal is no field, and nothing is kept
        expect([...errors, code(gone.error)]).toStrictEqual([
            'vault.blank',
            'vault.blank',
            'vault.no-field',
            'vault.no-field',
            'vault.no-field',
        ]);
        expect(said[2]).toMatch(/closed, or this Mac could not show it/u);
        expect([await shelf.all(here), keychain.items()]).toStrictEqual([[], []]);
    });
});
