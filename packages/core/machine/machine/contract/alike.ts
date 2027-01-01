import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// invariant: a login signed for a machine is told from another only by the host key it names, so a machine opens no
// session in one whose host key is another's too.
export const sharedHostKey = new Mode({
    code: 'machine.shared-host-key',
    repair: 'copy files with `spwn machines cp`, which still works, or ask the owner to make this machine again with a host key of its own',
    type: refused,
    when: 'another machine has the same host key, as two made from one image may, so no session is opened in it for a machine',
});
