import type { MachineMachinefile, Operation } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';

type File = MachineMachinefile;

// value: when a whole Machinefile last ended well on a machine, by any name it has; 0 when none is told.
const endOf = (operations: readonly Operation[], names: readonly string[]): number =>
    Math.max(
        0,
        ...operations
            .filter(({ asked, part }) => asked?.name === 'machinefile.apply' && part === 'whole')
            .filter(({ state, target }) => state === 'done' && names.includes(target))
            .map(({ ended }) => ended ?? 0),
    );

// invariant: an answer read before an installation ended well says nothing of what it left: that the machine did not
// invariant: match is unknown again until the next answer, which a machine stopped since never gives.
export function settledBy(
    file: Follow<File>,
    operations: Follow<readonly Operation[]>,
    names: () => readonly string[],
): Follow<File> {
    let ended = 0;
    const settled = (read: Read<File>): Read<File> =>
        read.kind === 'read' && read.at < ended && servedOf(read.value.matches) === false
            ? { ...read, value: { ...read.value, matches: UNSERVED } }
            : read;
    return (heard) => {
        let last: Read<File> | undefined;
        let told: readonly Operation[] = [];
        const look = (): boolean => {
            const before = ended;
            ended = Math.max(ended, endOf(told, names()));
            return ended > before;
        };
        const off = operations((read) => {
            told = read.kind === 'read' ? read.value : told;
            if (look() && last !== undefined) {
                heard(settled(last));
            }
        });
        const stop = file((read) => {
            last = read;
            look();
            heard(settled(read));
        });
        return () => {
            off();
            stop();
        };
    };
}
