import type { System } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { badMount } from '../../../contract/modes.ts';
import type { Home } from './ssh.ts';

// value: the bytes free on the disk of a folder, by the columns every `df` prints; none when it says none, so a disk
// that cannot be read refuses nothing by itself.
function roomBy(programs: Pick<System['programs'], 'run'>): NonNullable<Home['room']> {
    return async (context, folder) => {
        const said = await programs
            .run(context, { args: ['-Pk', folder], program: '/bin/df' })
            .catch(() => ({ exit: 1, output: '' }));
        const free = /\s(?<free>\d+)\s+\d+%\s+\S.*$/u.exec(said.output.trim())?.groups?.free;
        return said.exit === 0 && free !== undefined ? Number(free) * 1024 : undefined;
    };
}

// invariant: the home a machine shares folders of is the one the composition root opened, whose door reaches nothing
// past it and follows no link; a home that could not be opened shares nothing.
export function homeOf(home: {
    readonly homed?: (context: Context) => Promise<Home>;
    readonly programs: Pick<System['programs'], 'run'>;
}): (context: Context) => Promise<Home> {
    return async (context) => {
        if (home.homed === undefined) {
            throw badMount.of('the home');
        }
        try {
            const opened = await home.homed(context);
            return { ...opened, room: roomBy(home.programs) };
        } catch (error) {
            throw badMount.because('the home', error);
        }
    };
}
