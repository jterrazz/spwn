import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { taken } from '../../../contract/modes.ts';
import { proved } from '../../../internal/domain/proof.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { code } from '../../__setup__/contract.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Landing, lay, pathOf } from '../__setup__/landing.adapter.ts';
import { ownTart, told } from '../__setup__/told.ts';

const context = background();

async function ready() {
    const place = await disk();
    const model = new Landing(place, 'base');
    const [tart] = told((command) => model.answer(command));
    tart.reads(place.files);
    const expected = await identity(context, place.files, 'base', true);
    return { place, model, tart, expected };
}

describe('boundaries', () => {
    test('a second new disk appearing during clone makes the result ambiguous', async () => {
        // Given - the clone moves and a previously unseen unmarked disk takes its place
        const { place, model, tart, expected } = await ready();
        model.after = (verb, name) => {
            if (verb === 'clone') {
                model.move(name, 'actual');
                lay(place, name);
                model.guests.add(name);
            }
            return true;
        };

        // When - the adapter has two possible new disks
        const failed = await code(tart.create(context, 'dev', 'base', expected));

        // Then - it enrolls neither and mutates neither
        expect([
            failed !== '',
            model.acts,
            place.there(`${pathOf(model.stage)}/.spwn-guest`),
        ]).toStrictEqual([true, ['clone'], false]);
    });

    test('an existing marker at a fresh name rules out a clone', async () => {
        // Given - the folder landed with a marker a local clone never copies
        const { place, model, tart, expected } = await ready();
        model.after = (verb, name) => {
            if (verb === 'clone') {
                place.lay(`${pathOf(name)}/.spwn-guest`, new Uint8Array(32), 0o600);
            }
            return true;
        };

        // When - creation tries to issue the identity
        const failed = await code(tart.create(context, 'dev', 'base', expected));

        // Then - it leaves the marker and the disk alone
        expect([
            failed !== '',
            model.acts,
            place.holds(`${pathOf(model.stage)}/.spwn-guest`).bytes.every((byte) => byte === 0),
        ]).toStrictEqual([true, ['clone'], true]);
    });

    test('cancellation during MAC setup cleans only the staged disk', async () => {
        // Given - Tart changes the staged disk just before the run is cancelled
        const { model, tart, expected } = await ready();
        const [asked, end] = withCancel(context);
        model.after = (verb) => {
            if (verb === 'set') {
                end();
            }
            return true;
        };

        // When - cleanup runs outside caller cancellation
        const failed = await code(tart.create(asked, 'dev', 'base', expected));

        // Then - only the staged disk was removed
        expect([failed !== '', model.acts, [...model.guests]]).toStrictEqual([
            true,
            ['clone', 'set', 'delete'],
            ['base', 'removed'],
        ]);
    });

    test('a detached boot observes cancellation while preparing the program', async () => {
        // Given - the caller cancels during the executable check
        const { model, tart, expected } = await ready();
        const [asked, end] = withCancel(context);
        const installed = ownTart();
        tart.holding({
            installed,
            installs: { installed: async () => await Promise.resolve(installed) },
            sealed: async () => {
                end();
                await Promise.resolve();
            },
        });

        // When - the launch would outlive the caller
        const failed = await code(tart.boot(asked, 'base', [], expected));

        // Then - the runner receives no command
        expect([failed !== '', model.acts]).toStrictEqual([true, []]);
    });

    test('a lockdown proof for a different disk of the same name cannot bridge', async () => {
        // Given - the proof names the right guest and run but another disk
        const { model, tart, expected } = await ready();
        const proof = proved('base', 1, { read: true }, 'another');

        // When - a bridge would pass the current disk check
        const failed = await code(
            tart.bridge(context, 'base', { onto: 'en0', proof, shares: [] }, expected),
        );

        // Then - no bridge was dispatched
        expect([failed !== '', model.acts]).toStrictEqual([true, []]);
    });

    test('an ambiguous stopped guest cannot be deleted automatically', async () => {
        // Given - a second name folds to the same id
        const held = new Technology(
            { name: 'dev', identity: 'ours' },
            { name: 'dev ', identity: 'other' },
        );

        // When - the rule hands a real receipt
        const failed = await code(over(held).delete(context, 'dev', 'ours'));

        // Then - no deletion was requested
        expect([failed !== '', held.asked()]).toStrictEqual([true, []]);
    });

    test('loss while leasing prevents a lockdown dial even if the agent later recovers', async () => {
        // Given - the identity becomes unreadable during the address lookup
        const held = new Technology({ name: 'dev', identity: 'ours' });
        held.address = async () => {
            held.identity = async () => await Promise.resolve('');
            return await Promise.resolve('192.168.64.5');
        };
        let dialed = false;
        const lockdown = {
            lock: async () => {
                dialed = true;
                return await Promise.resolve({ read: true });
            },
        };

        // When - a private run would be admitted onto the bridge
        const failed = await code(
            over(held).start(context, 'dev', { network: 'bridged', lockdown, shares: [] }, 'ours'),
        );

        // Then - no dial, no stop and no second boot
        expect([failed !== '', dialed, held.asked()]).toStrictEqual([true, false, ['boot dev']]);
    });

    test('a guarded command cannot return a key after losing its disk', async () => {
        // Given - the command completes but another disk holds the name on return
        const held = new Technology(
            { name: 'dev', identity: 'ours', running: true },
            { name: 'other' },
        );
        held.inside = async () => {
            held.halt('dev');
            await held.rename(context, 'dev', 'actual');
            await held.rename(context, 'other', 'dev');
            return { exit: 0, output: 'stale' };
        };

        // When - the caller would consume the output
        const failed = await code(over(held).exec(context, 'dev', ['read'], { expected: 'ours' }));

        // Then - there is no answer to publish
        expect(failed).not.toBe('');
    });

    test.each(['clone', 'set', 'rename'])(
        'a public name taken during %s bars legacy fetch cleanup',
        async (step) => {
            // Given - the intended name is occupied by a new disk before the operation answers
            const { place, model, tart } = await ready();
            model.after = (verb) => {
                if (verb === step) {
                    if (step === 'rename') {
                        model.move('dev', 'actual');
                    }
                    lay(place, 'dev');
                    model.guests.add('dev');
                }
                return true;
            };

            // When - an image fetch could invite its caller to clean up by name
            const result = await code(
                tart.fetch(context, 'dev', `ghcr.io/a/b@sha256:${'0'.repeat(64)}`),
            );

            // Then - the caller sees an occupied name, and no command touched its occupant
            expect([result, model.acts, place.there(`${pathOf('dev')}/.spwn-guest`)]).toStrictEqual(
                [
                    taken.code,
                    step === 'clone'
                        ? ['clone']
                        : ['clone', 'set', step === 'set' ? 'delete' : 'rename'],
                    false,
                ],
            );
        },
    );

    test.each(['nonce', 'disk', 'directory'])(
        'a change of %s just after marker creation gives no receipt',
        async (what) => {
            // Given - the folder, disk or marker is substituted before the marker is read back
            const { place } = await ready();
            lay(place, 'dev');
            const { files } = place;
            const write = files.write.bind(files);
            const folder = pathOf('dev');
            const marker = `${folder}/.spwn-guest`;
            if (!files.fileIdentity || !files.nonce) {
                throw new Error('test disk lacks identities');
            }
            const watched = {
                ...files,
                identity: files.identity.bind(files),
                read: files.read.bind(files),
                fileIdentity: files.fileIdentity.bind(files),
                nonce: files.nonce.bind(files),
                write: async (...args: Parameters<typeof write>) => {
                    await write(...args);
                    if (what === 'nonce') {
                        place.lay(marker, new Uint8Array(32), 0o600);
                    } else if (what === 'disk') {
                        place.rename(`${folder}/disk.img`, 'original');
                        lay(place, 'dev');
                    } else {
                        place.rename(folder, 'original');
                        place.folder(folder);
                        place.rename('original/disk.img', `${folder}/disk.img`);
                        place.rename('original/.spwn-guest', marker);
                    }
                },
            };

            // When - the adapter attempts to issue a receipt
            const result = await identity(context, watched, 'dev', []);

            // Then - no unstable receipt escapes
            expect(result).toBe('');
        },
    );
});
