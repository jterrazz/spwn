import { background } from '../../../../../kernel/confirmation/context.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { codeOf, kept, pin, version } from '../../../__tests__/machine/program/kept.ts';
import { programPath } from '../../../internal/domain/program.ts';

const context = background();

describe('silent', () => {
    test.each([
        { code: '', sealed: 'once' as const, what: 'is let run and answers' },
        { code: 'machine.unreached', sealed: 'always' as const, what: 'fails its keep' },
    ])(
        'a silent program with the bytes of this build $what, and is never written again',
        async ({ code, sealed }) => {
            // Given - a machine that holds this very program and does not run it
            const guest = new Guest(pin).lay(programPath, built(version));
            guest.sealed = sealed;
            const program = shippedOf(version);
            const [keeper] = kept('linux', true, guest, program);

            // When - its program is kept
            const failed = await codeOf(async () => await keeper.keep(context, 'dev'));

            // Then - it was asked twice, and the program of this build was not even read
            expect([failed, guest.ran.length, program.reads()]).toStrictEqual([code, 2, 0]);
            expect(guest.files()).toStrictEqual({ [programPath]: `spwn-next ${version}\n` });
        },
    );
});
