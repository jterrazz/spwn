import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
    withCancel,
} from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { compose, githubSignIn, hidden } from '../../../composition.ts';
import { Keychain } from '../__setup__/keychain.adapter.ts';
import { ask, clock, code, newMac, signedIn, typed } from '../__setup__/mac.ts';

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
        expect(errors).toStrictEqual([
            'vault.no-field',
            'vault.no-sign-in',
            'vault.no-field',
            'vault.no-sign-in',
        ]);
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
            field: { available: () => true, typed: fail },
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

    test('planning checks support without obtaining either input and use transfers only private bytes', async () => {
        // Given - a console and an explicit provider handoff
        const context = recording(here);
        const requests: string[] = [];
        const bytes = Buffer.from(typed);
        const provider = signedIn.slice();
        const keychain = new Keychain();
        const shelf = inProcess();
        const vault = compose({
            clock,
            keychain,
            shelf,
            field: hidden({
                vaultFieldAvailable: () => 1,
                vaultField: (reason) => {
                    requests.push(reason);
                    return bytes;
                },
            }),
            signIns: githubSignIn({
                available: () => true,
                take: async () => {
                    requests.push('github');
                    return await Promise.resolve(provider);
                },
            }),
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
        const surfaces = JSON.stringify([
            requests,
            replies,
            listed,
            documents,
            recordedOutput(context),
        ]);

        // Then - only the two names and metadata are public and both input buffers are cleared
        expect([before, requests]).toStrictEqual([
            0,
            ["the value of deploy-token, kept in this Mac's vault", 'github'],
        ]);
        expect(replies.map((reply) => code(reply.error))).toStrictEqual(['', '', '', '']);
        expect(listed.out).toStrictEqual({
            secrets: [name, 'account'].map((entry) => ({
                name: entry,
                kind: 'token',
                added: '2026-11-30T06:00:00Z',
                granted: [],
            })),
        });
        const first = await keychain.open(context, 'vault.deploy-token');
        const second = await keychain.open(context, 'vault.account');
        expect([first.reveal(), second.reveal()]).toStrictEqual([typed, signedIn]);
        const leaked = [typed, signedIn].some((value) =>
            surfaces.includes(new TextDecoder().decode(value)),
        );
        expect([bytes.some(Boolean), provider.some(Boolean), leaked]).toStrictEqual([
            false,
            false,
            false,
        ]);
    });

    test('a cancelled request discards an answer that arrives late', async () => {
        // Given - the console saves after cancellation
        const [context, cancel] = withCancel(here);
        const bytes = typed.slice();
        const keychain = new Keychain();
        const field = hidden({
            vaultFieldAvailable: () => 1,
            vaultField: () => {
                cancel();
                return bytes;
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

    test('absence, cancellation, an empty reply and a failed start keep nothing', async () => {
        // Given - input capabilities that can disappear after a plan
        const keychain = new Keychain();
        const shelf = inProcess();
        let available = true;
        const answers = [
            () => -128,
            () => new Uint8Array(),
            () => {
                throw new Error('failed start');
            },
        ];
        const vault = compose({
            clock,
            shelf,
            keychain,
            field: hidden({
                vaultFieldAvailable: () => (available ? 1 : 0),
                vaultField: () => answers.shift()?.(),
            }),
            signIns: githubSignIn({
                available: () => available,
                take: async () => await Promise.reject(new Error('signed out')),
            }),
        });

        // When - the console cancels, submits a blank, fails and disappears
        const errors: string[] = [];
        for (const input of [{ name }, { name }, { name }, github]) {
            const result = await ask(vault.calls, here, add, input);
            errors.push(code(result.error));
        }
        available = false;
        for (const input of [{ name }, github, { name, 'from-sign-in': 'toString' }]) {
            const result = await ask(vault.calls, plan, add, input);
            errors.push(code(result.error));
        }

        // Then - unsupported requests and failed handoffs never fall back to another source
        expect(errors).toStrictEqual([
            'vault.no-field',
            'vault.blank',
            'vault.no-field',
            'vault.no-sign-in',
            'vault.no-field',
            'vault.no-sign-in',
            'vault.no-sign-in',
        ]);
        expect([await shelf.all(here), keychain.items()]).toStrictEqual([[], []]);
    });
});
