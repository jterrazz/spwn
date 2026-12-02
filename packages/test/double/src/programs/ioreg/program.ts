import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const statistics: Respond = (state) => {
    if (state.hardware.kernel !== 'Darwin') {
        return [refused, state];
    }
    return [
        said({
            stdout:
                '+-o IOBlockStorageDriver  <class IOBlockStorageDriver, id 0x100000a2b, registered, matched, active, busy 0 (0 ms), retain 7>\n' +
                '    {\n' +
                `      "Statistics" = {"Operations (Write)"=120000,"Bytes (Read)"=4294967296,"Errors (Write)"=0,"Bytes (Write)"=${state.hardware.written},"Operations (Read)"=90000,"Errors (Read)"=0}\n` +
                '    }\n',
        }),
        state,
    ];
};

export const program = defineModel({
    scenarios: [{ respond: statistics, shape: '-r -c IOBlockStorageDriver -k Statistics' }],
    description:
        "`ioreg -r -c IOBlockStorageDriver -k Statistics`, the drivers of a Mac's disks with what each counted since the Mac started, as far as a case has said it: one driver, whose bytes written are what the state reports written, every other count a constant the state does not hold. A kernel that is not a Mac's is refused. It reads nothing of a machine.",
    program: 'ioreg',
});
