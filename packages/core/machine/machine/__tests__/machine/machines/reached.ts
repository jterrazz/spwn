import { closedPath, sourceChanged } from '../../../contract/big.ts';
import { unknownCopy } from '../../../contract/cancelled.ts';
import { pastRoom } from '../../../internal/domain/copy.ts';

// value: how a copy ends when its file changes as it is read, its disk has no room for it, its machine never said how it
// went, and its path is closed to the machine's user.
export const stopped = {
    onAltered: sourceChanged.of('Documents/report.pdf'),
    onCrowded: pastRoom('build:~/report.pdf', 2 ** 31, 1.5 * 2 ** 30),
    onDoubt: unknownCopy.of('build:left.pdf'),
    onShut: closedPath.of('build:/root/report.pdf'),
};

// value: a word too long to call a machine by.
const long = 'x'.repeat(65);

const reachedBox = '{"machine":"box","address":"192.168.64.9","config":"/state/ssh/config"}';

// value: the outcomes of the three calls that reach into a machine: a session, a command, a copy.
export function reachLines(mac: string): readonly string[] {
    const report = `${mac}/Documents/report.pdf`;
    return [
        `machines.ssh | done | onReach | machines ssh box | 0 | ${reachedBox} | `,
        `machines.ssh | machine.bad-name | onReach | machines ssh ${long} | 2 |  | machine.bad-name: ${long}`,
        'machines.ssh | machine.no-machine | onReach | machines ssh ghost | 2 |  | machine.no-machine: ghost',
        'machines.ssh | machine.elsewhere | onReach | machines ssh mini/build | 2 |  | machine.elsewhere: mini',
        'machines.ssh | machine.not-running | onReach | machines ssh off | 2 |  | machine.not-running: off',
        'machines.ssh | machine.unmade | onReach | machines ssh half | 2 |  | machine.unmade: half',
        'machines.ssh | machine.unpinned | onReach | machines ssh loose | 2 |  | machine.unpinned: loose',
        'machines.ssh | machine.host-failed | onUnreached | machines ssh box | 1 |  | machine.host-failed: box: the records are unreadable',
        `machines.exec | done | onReach | machines exec box -- uname -a | 0 | ${reachedBox} | `,
        `machines.exec | machine.bad-name | onReach | machines exec ${long} -- uname | 2 |  | machine.bad-name: ${long}`,
        'machines.exec | machine.bad-command | onReach | machines exec box -- a\u0000b | 2 |  | machine.bad-command: box',
        'machines.exec | machine.no-machine | onReach | machines exec ghost -- uname | 2 |  | machine.no-machine: ghost',
        'machines.exec | machine.elsewhere | onReach | machines exec mini/build -- uname | 2 |  | machine.elsewhere: mini',
        'machines.exec | machine.not-running | onReach | machines exec off -- uname | 2 |  | machine.not-running: off',
        'machines.exec | machine.unmade | onReach | machines exec half -- uname | 2 |  | machine.unmade: half',
        'machines.exec | machine.unpinned | onReach | machines exec loose -- uname | 2 |  | machine.unpinned: loose',
        'machines.exec | machine.host-failed | onUnreached | machines exec box -- uname | 1 |  | machine.host-failed: box: the records are unreadable',
        `machines.cp | done | onCopy | machines cp ${report} build:. | 0 | {"source":"${report}","destination":"build:~/report.pdf","bytes":11} | `,
        `machines.cp | machine.exists | onCopy | machines cp ${report} build:. | 2 |  | machine.exists: build:~/report.pdf`,
        `machines.cp | machine.bad-path | onCopy | machines cp ${mac}/.ssh/config build:. | 2 |  | machine.bad-path: ${mac}/.ssh/config: a copy never reaches Library nor a hidden file or folder of your home, where keys are kept`,
        `machines.cp | machine.too-big | onCopy | machines cp ${mac}/Projects/site build:. | 2 |  | machine.too-big: Projects/site: it holds more than the limit of 256 MiB`,
        `machines.cp | machine.no-room | onCrowded | machines cp ${report} build:. | 2 |  | machine.no-room: build:~/report.pdf: it needs 2 GiB and the disk there has 1.5 GiB free`,
        `machines.cp | machine.source-changed | onAltered | machines cp ${report} build:. | 2 |  | machine.source-changed: Documents/report.pdf`,
        `machines.cp | machine.closed-path | onShut | machines cp ${report} build:/root | 2 |  | machine.closed-path: build:/root/report.pdf`,
        `machines.cp | machine.bad-name | onCopy | machines cp ${report} ${long}:. | 2 |  | machine.bad-name: ${long}`,
        `machines.cp | machine.no-machine | onCopy | machines cp ${report} ghost:. | 2 |  | machine.no-machine: ghost`,
        `machines.cp | machine.not-running | onCopy | machines cp ${report} off:. | 2 |  | machine.not-running: off`,
        `machines.cp | machine.unmade | onCopy | machines cp ${report} half:. | 2 |  | machine.unmade: half`,
        `machines.cp | machine.unpinned | onCopy | machines cp ${report} raw:. | 2 |  | machine.unpinned: raw`,
        `machines.cp | machine.unreached | onCopy | machines cp ${report} far:. | 1 |  | machine.unreached: far: no route to it`,
        `machines.cp | machine.copy-cancelled | onLeft | machines cp ${report} build:left.pdf | 2 |  | machine.copy-cancelled: build:left.pdf`,
        `machines.cp | machine.copy-unknown | onDoubt | machines cp ${report} build:left.pdf | 2 |  | machine.copy-unknown: build:left.pdf`,
        `machines.cp | machine.host-failed | offHost | machines cp dev:report.pdf ${mac}/Downloads | 1 |  | machine.host-failed: dev: the host is unplugged`,
    ];
}
