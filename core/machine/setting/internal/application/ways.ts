import {
    link,
    noDoor,
    notAFile,
    notOwner,
    openFolder,
    tooLarge,
    twoNames,
} from '../../../../engine/system/contract/errors.ts';
import { ShutError } from '../../../../engine/system/contract/shut.ts';
import { FailureError, held } from '../../../../kernel/failure/failure.ts';
import { noHome, notApplied, Unmanaged } from '../../contract/errors.ts';
import { TextError } from './text.ts';

const out = 'take the setting out of the Machinefile';

function word(said: string): string {
    return /^[\w./-]+$/u.test(said) ? said : `'${said.replaceAll("'", String.raw`'\''`)}'`;
}

function run(command: string): string {
    return `on the machine, from the home folder, run \`${command}\`, then ask again`;
}

function above(path: string): string {
    const slash = path.lastIndexOf('/');
    return slash === -1 ? '.' : path.slice(0, slash);
}

// value: the file or the folder of the home a door says it stopped at, after the name of its machine.
function placeOf(subject: string, file: string): string {
    const said = subject.slice(subject.lastIndexOf(': ') + 1).trim();
    return said === '.' || file.startsWith(`${said}/`) ? said : file;
}

// value: the name of the copy a repair makes, which no program but these repairs gives.
function copyOf(path: string): string {
    return word(`${path}.spwn-copy`);
}

// invariant: the file is replaced in one rename by a copy of it, passed through a program when one is named, and only
// once the copy is whole. The command may be run again: it takes away the copy a run that failed left.
function copying(file: string, through?: string): string {
    const [from, copy] = [word(file), copyOf(file)];
    const pass =
        through === undefined ? '' : `chmod u+w ${copy} && ${through} < ${from} > ${copy} && `;
    return `rm -f ${copy} && cp -p ${from} ${copy} && ${pass}mv -f ${copy} ${from}`;
}

function folderOf(place: string, file: string): string {
    return word(place === file ? above(file) : place);
}

// value: why a file cannot be managed as it is, and the repair that keeps every line of it.
type Way = { readonly repair: string; readonly why: string };

type Find = (place: string, file: string) => Way;

const linked: Find = (place, file) => {
    if (place === file) {
        return { repair: run(copying(file)), why: `${file} is a link` };
    }
    const [from, copy] = [word(place), copyOf(place)];
    return {
        repair: `${run(
            `if [ -L ${from} ]; then rm -rf ${copy}; if cp -RpL ${from} ${copy}; then ( trap '' HUP INT TERM; rm ${from} && mv ${copy} ${from} ); else rm -rf ${copy}; false; fi; elif [ ! -e ${from} ]; then mv ${copy} ${from}; fi`,
        )}. If it ends on an entry cp cannot copy, nothing was changed: look at that entry, a link that leads nowhere or a file its user may not read, then mend it or take it away, and run the command again`,
        why: `${place} is a link`,
    };
};

function shutOf({ kind }: ShutError, place: string, file: string): Way {
    if (kind === 'room') {
        return {
            repair: 'nothing in it was changed. Free some space on its disk, which may be full, then ask again',
            why: `the machine could not write ${place}`,
        };
    }
    if (kind === 'mode') {
        return {
            repair: 'nothing in it was changed. Look at whether the disk of this home lets its user change the mode of a file, then ask again',
            why: `the machine would not change the mode of the copy it writes ${place} from`,
        };
    }
    if (kind === 'copy') {
        const [from, copy] = [word(place), copyOf(place)];
        return {
            repair: run(`[ -e ${from} ] || mv ${copy} ${from}`),
            why: `${place} is not there, and ${copy} holds what a repair that was cut copied of it`,
        };
    }
    if (kind === 'file') {
        return { repair: run(`chmod u+r ${word(file)}`), why: `its user may not read ${file}` };
    }
    const folder = folderOf(place, file);
    return {
        repair: run(`chmod u+rwx ${folder}`),
        why: `its user may not write in the folder ${folder}`,
    };
}

const plain: Find = (place) => ({
    repair: `look at what stands there on the machine and put a plain one in its place yourself, then ask again; or ${out}`,
    why: `${place} is no plain file or folder`,
});

// invariant: the command gives the file to the account that runs it, so it is told to the account of the home alone:
// run by any other, it would take the file from the one that signs in with it.
const theirs: Find = (place) => ({
    repair: `Spwn changes nothing in it: to leave it so, ${out}; to let Spwn write it, sign in as the account of this home, run \`sudo chown "$(id -un)" ${word(place)}\` from the home folder, make Spwn run as that account, then ask again`,
    why: `${place} belongs to another account than the one Spwn runs as there`,
});

const opened: Find = (place, file) => ({
    repair: run(`chmod go-w ${folderOf(place, file)}`),
    why: `other accounts may write in the folder ${folderOf(place, file)}`,
});

const large: Find = (_place, file) => ({
    repair: `every line in it keeps working as it is, and Spwn changes the file again only once it is under 64 KiB: to keep it this large, ${out}`,
    why: `${file} is too large for Spwn`,
});

const twice: Find = (_place, file) => ({
    repair: run(copying(file)),
    why: `${file} has a second name`,
});

const ways: ReadonlyMap<string, Find> = new Map([
    [link.code, linked],
    [notAFile.code, plain],
    [notOwner.code, theirs],
    [openFolder.code, opened],
    [tooLarge.code, large],
    [twoNames.code, twice],
]);

// value: the lines at fault by their numbers, the first ten of them.
function numbered(lines: readonly number[]): string {
    const more = lines.length - 10;
    const said = `${lines.length === 1 ? 'line' : 'lines'} ${lines.slice(0, 10).join(', ')}`;
    return more > 0 ? `${said} and ${String(more)} more` : said;
}

// value: the command that converts a file to UTF-8 once: one that is UTF-8 already is left as it is.
function guarded(file: string, from: string): string {
    const convert = copying(file, `iconv -f ${from} -t UTF-8`);
    return `iconv -f UTF-8 -t UTF-8 < ${word(file)} > /dev/null 2>&1 || { ${convert}; }`;
}

// invariant: a line already read as UTF-8 is never offered to a conversion, which would change a command or a path in
// the options of a key; nor is a file converted twice.
function textOf({ latin, lines, nul, wide }: TextError, file: string): Way {
    if (wide !== 'no') {
        const convert = guarded(file, 'UTF-16');
        return {
            repair:
                wide === 'whole'
                    ? run(convert)
                    : `on the machine, open ${file}, check every line and save it as UTF-8 text, then ask again`,
            why: `${file} is UTF-16 text`,
        };
    }
    const at = numbered(lines);
    if (nul) {
        return {
            repair: run(copying(file, String.raw`LC_ALL=C tr -d '\000'`)),
            why: `${file} holds a NUL byte, on ${at}`,
        };
    }
    const why = `${file} is not UTF-8 text, on ${at}`;
    const retype = `on the machine, open ${file}, retype the accented letters of ${at} alone and save it as UTF-8 text, then ask again`;
    if (!latin) {
        return { repair: retype, why };
    }
    const command = guarded(file, 'LATIN1');
    return {
        repair: `${retype}. If it was written in Latin-1, you can instead, from the home folder, run \`${command}\`, then ask again: it rewrites every accented letter of the file, so check its lines with options afterwards`,
        why,
    };
}

function wayOf(error: unknown, file: string): undefined | Way {
    if (error instanceof TextError) {
        return textOf(error, file);
    }
    const refused = held(error);
    if (refused === undefined) {
        return undefined;
    }
    const place = placeOf(refused.subject, file);
    const cause = refused.unwrap();
    return cause instanceof ShutError
        ? shutOf(cause, place, file)
        : ways.get(refused.mode.code)?.(place, file);
}

// invariant: a file of the home Spwn only keeps a block in is its owner's, and may be what lets them sign in: the way
// out said for it keeps every line where it is, and never moves the file away nor empties it.
export function unread(name: string, file: string, error: unknown): Error {
    const subject = `${name}: ${file}`;
    if (held(error)?.mode.code === noDoor.code) {
        return noHome.because(subject, error);
    }
    const way = wayOf(error, file);
    return way === undefined
        ? notApplied.because(subject, error)
        : new FailureError(new Unmanaged(way.repair), subject, new Error(way.why));
}
