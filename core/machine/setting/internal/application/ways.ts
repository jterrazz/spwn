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

// value: the file replaced in one rename by a copy of it, passed through a program when one is named.
function copied(file: string, through?: string): string {
    const [from, copy] = [word(file), word(`${file}.new`)];
    const pass = through === undefined ? '' : `${through} < ${from} > ${copy} && `;
    return run(`test ! -e ${copy} && cp -p ${from} ${copy} && ${pass}mv -f ${copy} ${from}`);
}

function folderOf(place: string, file: string): string {
    return word(place === file ? above(file) : place);
}

// value: why a file cannot be managed as it is, and the repair that keeps every line of it.
type Way = { readonly repair: string; readonly why: string };

type Find = (place: string, file: string) => Way;

const linked: Find = (place, file) => {
    if (place === file) {
        return { repair: copied(file), why: `${file} is a link` };
    }
    const [from, copy] = [word(place), word(`${place}.new`)];
    return {
        repair: run(
            `test ! -e ${copy} && cp -RpL ${from} ${copy} && rm ${from} && mv ${copy} ${from}`,
        ),
        why: `${place} is a link`,
    };
};

function shutOf({ kind }: ShutError, place: string, file: string): Way {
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
    repair: copied(file),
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

function wayOf(error: unknown, file: string): undefined | Way {
    if (error instanceof TextError) {
        return error.nul
            ? { repair: copied(file, String.raw`tr -d '\000'`), why: `${file} holds a NUL byte` }
            : {
                  repair: copied(file, 'iconv -f LATIN1 -t UTF-8'),
                  why: `${file} is not UTF-8 text`,
              };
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
