import { defineModel } from '../../define.ts';
import { said, unproven } from '../../program.ts';
import type { Respond } from '../../program.ts';

const interfaces: Respond = (state) => {
    if (state.hardware.kernel !== 'Darwin') {
        return [unproven, state];
    }
    const received = String(state.hardware.received).padStart(10);
    return [
        said({
            stdout:
                'Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll\n' +
                'lo0        16384 <Link#1>                          4000     0     512000     4000     0     512000     0\n' +
                'lo0        16384 127           localhost           4000     -     512000     4000     -     512000     -\n' +
                `en0        1500  <Link#11>   3c:22:fb:00:00:01   900000     0 ${received}   300000     0   41943040     0\n` +
                `en0        1500  192.168.1     192.168.1.20      900000     - ${received}   300000     -   41943040     -\n`,
        }),
        state,
    ];
};

export const program = defineModel({
    claims: [{ respond: interfaces, shape: '-ib' }],
    description:
        "`netstat -ib`, a Mac's interfaces with the bytes each moved since the Mac started, as far as a case has said it: the loopback, then one interface whose bytes received are what the state reports received, each with its row of the link and its row of an address. Every other count is a constant the state does not hold. A kernel that is not a Mac's is unproven. It reads nothing of a machine.",
    program: 'netstat',
});
