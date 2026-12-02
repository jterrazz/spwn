import { packageData } from '../../../case/own.ts';
import { mapTree, read } from '../../../double/src/case.ts';
import { Computer } from '../../../double/src/machine.ts';
import { settled } from '../../../double/src/settle.ts';
import { macOS } from '../../../double/src/systems.ts';
import { same, verify } from '../../../double/src/verify.ts';

const tree = mapTree(packageData().files);

// value: what the Go kit printed for `df -Pk /` on a Mac, as its case `programs/df/cases/root.spec.yaml` says it.

const goDf =
    'Filesystem     1024-blocks      Used Available Capacity Mounted on\n/dev/root         30298176   4862140  25436036      17% /\n';

function unheld(uid: number, gui: boolean): Computer {
    const system = macOS();
    const mac = new Computer(system, system.laid({}), false);
    mac.state.uid = uid;
    mac.state.states.session = { gui };
    return mac;
}

describe('macos', () => {
    afterEach(settled);

    test('a Mac prints df in its own columns, the share of what is used and left, where the Go kit printed the GNU ones', () => {
        // Given - the case of a real Mac's root, which the cases of the emulator hold, and what the Go kit printed
        const found = read(tree)['programs/df/emulated/root-seeded-on-darwin.spec.yaml'];
        const said = found?.runs[0]?.stdout ?? '';
        const goAsked = same(said, goDf);
        const ours = verify(tree).findings;

        // Then - the Go kit's answer is not the case's, and the emulator's double is
        expect([goAsked, ours]).toStrictEqual([false, []]);
    });

    test('a Mac refuses to boot a job out of the domain of another user, of a session that has no graphical one, and says 3 of its own user domain', () => {
        // Given - the user of uid 502 on a Mac, once logged in at the machine and once over ssh
        const lay = (gui: boolean): Computer => unheld(502, gui);
        const answers = [
            lay(true).run(['launchctl', 'bootout', 'gui/501/sh.spwn.proof.none']),
            lay(false).run(['launchctl', 'bootout', 'gui/502/sh.spwn.proof.none']),
            lay(false).run(['launchctl', 'bootout', 'user/502/sh.spwn.proof.none']),
            unheld(501, true).run(['launchctl', 'bootout', 'gui/501/sh.spwn.proof.none']),
        ].map((each) => [each.exit, each.stderr]);

        const shared = 'programs/launchctl/cases/bootout-of-none.spec.yaml';
        const goRun = read(mapTree({ [shared]: tree.read(shared) ?? '' }))[shared]?.runs[0];
        const ourRun =
            read(tree)['programs/launchctl/emulated/bootout-of-another-user-on-darwin.spec.yaml']
                ?.runs[0];

        // Then - the Go kit answered 3 to the very command the emulator's case says 1 to, and a Mac of uid 501 has 3
        expect([goRun?.command === ourRun?.command, goRun?.exit, ourRun?.exit]).toStrictEqual([
            true,
            3,
            1,
        ]);
        expect(answers).toStrictEqual([
            [1, 'Boot-out failed: 1: Operation not permitted\n'],
            [125, 'Boot-out failed: 125: Domain does not support specified action\n'],
            [3, 'Boot-out failed: 3: No such process\n'],
            [3, 'Boot-out failed: 3: No such process\n'],
        ]);
    });
});
