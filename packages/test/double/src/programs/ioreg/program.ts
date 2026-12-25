import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: what a Mac says of the driver of a disk, in its own order: every property, and the counts among them.
function properties(written: number): readonly (readonly [string, string])[] {
    const family = '"com.apple.iokit.IOStorageFamily"';
    return [
        ['IOClass', '"IOBlockStorageDriver"'],
        ['CFBundleIdentifier', family],
        ['IOProviderClass', '"IOBlockStorageDevice"'],
        ['IOPropertyMatch', '{"device-type"="Generic"}'],
        ['IOPowerManagement', '{"CapabilityFlags"=0,"CurrentPowerState"=0}'],
        ['IOProbeScore', '0'],
        ['IOMatchedAtBoot', 'Yes'],
        ['IOGeneralInterest', '"IOCommand is not serializable"'],
        ['IOMatchCategory', '"IODefaultMatchCategory"'],
        [
            'Statistics',
            `{"Operations (Write)"=120000,"Latency Time (Write)"=0,"Bytes (Read)"=4294967296,"Errors (Write)"=0,"Total Time (Read)"=36000000000,"Latency Time (Read)"=0,"Retries (Read)"=0,"Errors (Read)"=0,"Total Time (Write)"=48000000000,"Bytes (Write)"=${written},"Operations (Read)"=90000,"Retries (Write)"=0}`,
        ],
        ['IOPersonalityPublisher', family],
        ['CFBundleIdentifierKernel', family],
    ];
}

const statistics: Respond = (state) => {
    if (state.hardware.kernel !== 'Darwin') {
        return [refused, state];
    }
    return [
        said({
            stdout:
                `+-o IOBlockStorageDriver  <class IOBlockStorageDriver, id 0x100000a2b, registered, matched, active, busy 0 (0 ms), retain 7>\n` +
                `  | {\n${properties(state.hardware.written)
                    .map(([name, value]) => `  |   "${name}" = ${value}\n`)
                    .join('')}  | }\n` +
                `  | \n` +
                `  +-o Disk Media  <class IOMedia, id 0x100000a2c, registered, matched, active, busy 0 (0 ms), retain 11>\n` +
                `    +-o IOMediaBSDClient  <class IOMediaBSDClient, id 0x100000a2d, registered, matched, active, busy 0 (0 ms), retain 6>\n`,
        }),
        state,
    ];
};

export const program = defineModel({
    scenarios: [{ respond: statistics, shape: '-r -c IOBlockStorageDriver -k Statistics' }],
    description:
        "`ioreg -r -c IOBlockStorageDriver -k Statistics`, the drivers of a Mac's disks with every property of each, what it counted since the Mac started among them, and the disk under it, as far as a case has said it: one driver, whose bytes written are what the state reports written, every other count a constant the state does not hold. A kernel that is not a Mac's is refused. It reads nothing of a machine.",
    program: 'ioreg',
});
