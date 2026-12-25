import { Computer } from '../../../double/src/machine.ts';
import { settled } from '../../../double/src/settle.ts';
import { macOS } from '../../../double/src/systems.ts';

function unheld(uid: number, gui: boolean): Computer {
    const system = macOS();
    const mac = new Computer(system, system.laid({}), false);
    mac.state.uid = uid;
    mac.state.states.session = { gui };
    return mac;
}

describe('macos', () => {
    afterEach(settled);

    test('a Mac refuses to boot a job out of the domain of another user, of a session that has no graphical one, and says 3 of its own user domain', () => {
        // Given - the user of uid 502 on a Mac, once logged in at the machine and once over ssh
        const lay = (gui: boolean): Computer => unheld(502, gui);
        const answers = [
            lay(true).run(['launchctl', 'bootout', 'gui/501/sh.spwn.proof.none']),
            lay(false).run(['launchctl', 'bootout', 'gui/502/sh.spwn.proof.none']),
            lay(false).run(['launchctl', 'bootout', 'user/502/sh.spwn.proof.none']),
            unheld(501, true).run(['launchctl', 'bootout', 'gui/501/sh.spwn.proof.none']),
        ].map((each) => [each.exit, each.stderr]);

        // Then - each is refused for its own reason, and a Mac of uid 501 answers 3 of its own domain
        expect(answers).toStrictEqual([
            [1, 'Boot-out failed: 1: Operation not permitted\n'],
            [125, 'Boot-out failed: 125: Domain does not support specified action\n'],
            [3, 'Boot-out failed: 3: No such process\n'],
            [3, 'Boot-out failed: 3: No such process\n'],
        ]);
    });
});
