// value: the list of mounts of the system a proof runs on, written in a file and read in place of the system's own, so
// one proof plays the reading of Linux on Linux and the one of a Mac on a Mac.
const mac = process.platform === 'darwin';

// value: the line of the disk of the system itself, which every list opens with.
export const systemDisk = mac
    ? '/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)\n'
    : '22 1 0:21 / / rw - ext4 /dev/sda1 rw\n';

// value: the line of a disk mounted at a path, which Linux writes its own way.
export function mountedAt(path: string): string {
    if (mac) {
        return `/dev/disk9s1 on ${path} (apfs, local, nodev, nosuid)\n`;
    }
    const written = path
        .replaceAll('\\', String.raw`\134`)
        .replaceAll(' ', String.raw`\040`)
        .replaceAll('\t', String.raw`\011`)
        .replaceAll('\n', String.raw`\012`);
    return `30 22 0:21 /mine ${written} rw - ext4 /dev/sda1 rw\n`;
}

// value: the lists that do not tell what is mounted: an empty one, one with a line that is cut, one with no path.
export const untold: readonly string[] = [
    '',
    `${systemDisk}${mac ? '/dev/disk9s1' : '30 22 0:21 /mine'}`,
    `${systemDisk}${mac ? '/dev/disk9s1 on nowhere (apfs)\n' : '30 22 0:21 /mine nowhere rw\n'}`,
];

// value: whether a line of the list can say a path with a line break in it: a Mac writes one as it is.
export const breaksTold = !mac;

// value: a word of a command that reads the list of that file in place of the system's.
export function readingMounts(word: string, list: string): string {
    return mac
        ? word.replaceAll('/sbin/mount', () => `/bin/cat '${list}'`)
        : word.replaceAll('/proc/self/mountinfo', () => list);
}
