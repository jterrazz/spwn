import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { taken } from '../../../contract/modes.ts';
import { proved } from '../../../internal/domain/proof.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { code } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Landing, pathOf } from '../__setup__/landing.adapter.ts';
import { ownTart, told } from '../__setup__/told.ts';

const context = background();

async function ready() {
    const place = await disk();
    const model = new Landing(place, 'base', 'other');
    const [tart] = told((command) => model.answer(command));
    tart.reads(place.files);
    const source = await identity(context, place.files, 'base', true);
    return { model, tart, source, place };
}

describe('adapter', () => {
    test.each(['clone', 'set', 'rename'] as const)(
        'a switch after %s cannot enroll, alter or delete a different disk',
        async (at) => {
            // Given - the clone really lands and a guest without a marker takes its place
            const { model, tart, source, place } = await ready();
            let switched = '';
            model.after = (verb, name) => {
                if (verb === at) {
                    switched = name;
                    model.swap(name);
                }
                return verb !== 'set' || at !== 'set';
            };

            // When - creation would next set a MAC, clean up a failure or answer success
            const failed = await code(over(tart).create(context, 'dev', 'base', source));

            // Then - no later mutation targets the replacement
            expect([
                failed !== '',
                switched !== '',
                model.acts,
                place.there(`${pathOf(switched)}/.spwn-guest`),
            ]).toStrictEqual([
                true,
                true,
                ['clone', 'set', 'rename'].slice(0, ['clone', 'set', 'rename'].indexOf(at) + 1),
                false,
            ]);
        },
    );

    test('a moved guest cannot become the sole new entry and receive a marker', async () => {
        // Given - the clone left the folder and another previously listed disk took its name
        const { model, tart, source, place } = await ready();
        model.after = (verb, name) => {
            if (verb === 'clone') {
                place.rename(pathOf(name), 'outside');
                model.move('other', name);
            }
            return true;
        };

        // When - the new entry has an old disk
        const failed = await code(tart.create(context, 'dev', 'base', source));

        // Then - it receives no marker or MAC
        expect([
            failed !== '',
            model.acts,
            place.there(`${pathOf(model.stage)}/.spwn-guest`),
        ]).toStrictEqual([true, ['clone'], false]);
    });

    test('an active stage stays out of inventory through MAC setup', async () => {
        // Given - a concurrent caller reads the local inventory while a clone is being prepared
        const { model, tart, source } = await ready();
        const entered = Promise.withResolvers<undefined>();
        const release = Promise.withResolvers<undefined>();
        const [busy] = told(async (command) => {
            const answer = model.answer(command);
            if (command.args?.[0] === 'set') {
                entered.resolve(undefined);
                await release.promise;
            }
            return answer;
        });
        busy.reads(model.place.files);
        const making = busy.create(context, 'dev', 'base', source);
        await entered.promise;

        // When - the caller lists guests and the clone is then published
        const before = await busy.guests(context);
        release.resolve(undefined);
        const made = await making;

        // Then - the stage was private, and the published disk is identifiable
        expect([
            before.map((guest) => guest.name),
            made.identity === (await tart.identity(context, 'dev')),
        ]).toStrictEqual([['base', 'other'], true]);
    });

    test('a failed clone may have published a disk but grants no cleanup authority', async () => {
        // Given - clone exits badly after another guest took its name
        const { model, tart, source } = await ready();
        model.after = (verb, name) => {
            if (verb === 'clone') {
                model.swap(name);
                return false;
            }
            return true;
        };

        // When - the adapter sees the failure
        const failed = await code(tart.create(context, 'dev', 'base', source));

        // Then - neither disk was touched
        expect([
            failed !== '',
            model.acts,
            model.guests.has('actual'),
            model.guests.has(model.stage),
        ]).toStrictEqual([true, ['clone'], true, true]);
    });

    test('a substituted source during clone bars publication', async () => {
        // Given - the image changes as clone finishes
        const { model, tart, source } = await ready();
        model.after = (verb) => {
            if (verb === 'clone') {
                model.swap('base');
            }
            return true;
        };

        // When - the source proof is lost
        const failed = await code(tart.create(context, 'dev', 'base', source));

        // Then - no prepared guest was offered
        expect([failed !== '', model.guests.has('dev'), model.acts.includes('set')]).toStrictEqual([
            true,
            false,
            false,
        ]);
    });

    test('a late claimant at the public name never receives a MAC or cleanup', async () => {
        // Given - another disk takes dev before publication
        const { model, tart, source, place } = await ready();
        model.after = (verb, name) => {
            if (verb === 'clone') {
                if (name === 'dev') {
                    model.swap(name);
                } else {
                    model.move('other', 'dev');
                }
            }
            return true;
        };

        // When - the guarded clone cannot land
        const failed = await code(tart.create(context, 'dev', 'base', source));

        // Then - the public name still belongs to the stranger
        const contents = place.holds(`${pathOf('dev')}/disk.img`);
        expect([
            failed === taken.code,
            model.stage !== 'dev',
            new TextDecoder().decode(contents.bytes),
            place.there(`${pathOf('dev')}/.spwn-guest`),
        ]).toStrictEqual([true, true, 'other', false]);
    });

    test('the original receipt survives a successful rename and cannot be reissued to a substitute', async () => {
        // Given - the real adapter makes a stopped guest
        const { model, tart, source } = await ready();
        const opened = over(tart);
        const made = await opened.create(context, 'dev', 'base', source);
        const actual = await tart.identity(context, 'dev');

        // When - another guest takes the name before a legacy caller asks for issuance
        const other = await identity(context, model.place.files, 'other', true);
        model.swap('dev');
        const issued = await opened.identity?.(context, 'dev', true);

        // Then - the actual disk has the issued identity, and the substitute keeps its own marker
        expect([
            made.identity === actual,
            Boolean(actual),
            issued,
            (await tart.identity(context, 'dev')) === other,
            model.acts,
        ]).toStrictEqual([true, true, '', true, ['clone', 'set', 'rename']]);
    });

    test.each([
        'stop',
        'boot',
        'share',
        'bridge',
        'exec',
        'delete',
        'rename',
        'resize',
        'clone',
    ] as const)('a swap during executable verification bars %s at the runner', async (act) => {
        // Given - the final check of the Tart executable itself yields to a substitution
        const { model, tart, source } = await ready();
        const installed = ownTart();
        tart.holding({
            installed,
            installs: { installed: async () => await Promise.resolve(installed) },
            sealed: async () => {
                if (model.guests.has('other')) {
                    model.swap('base');
                }
                await Promise.resolve(undefined);
            },
        });
        const share = { folder: '/work', tag: 'work', readOnly: true };
        const proof = proved('base', 1, { read: true }, source);
        const acts = {
            boot: async () => {
                await tart.boot(context, 'base', [], source);
            },
            share: async () => {
                await tart.boot(context, 'base', [share], source);
            },
            bridge: async () => {
                await tart.bridge(context, 'base', { onto: 'en0', proof, shares: [share] }, source);
            },
            stop: async () => {
                await tart.stop(context, 'base', source);
            },
            exec: async () => await tart.exec(context, 'base', ['write'], source),
            delete: async () => {
                await tart.delete(context, 'base', source);
            },
            rename: async () => {
                await tart.rename(context, 'base', 'new', source);
            },
            resize: async () => {
                await tart.resize(context, 'base', { cpus: 2, disk: 100, memory: 0 }, source);
            },
            clone: async () => await tart.create(context, 'dev', 'base', source),
        };

        // When - the adapter prepares the action
        const failed = await code(acts[act]());

        // Then - even after async preparation there is no dispatch to the runner
        expect([failed !== '', model.guests.has('actual'), model.acts]).toStrictEqual([
            true,
            true,
            [],
        ]);
    });
});
