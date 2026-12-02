import type { Program } from './define.ts';
import { program as aptGet } from './programs/apt-get/program.ts';
import { program as brew } from './programs/brew/program.ts';
import { program as caffeinate } from './programs/caffeinate/program.ts';
import { program as cat } from './programs/cat/program.ts';
import { program as curl } from './programs/curl/program.ts';
import { program as date } from './programs/date/program.ts';
import { program as defaults } from './programs/defaults/program.ts';
import { program as df } from './programs/df/program.ts';
import { program as dpkgQuery } from './programs/dpkg-query/program.ts';
import { program as du } from './programs/du/program.ts';
import { program as getent } from './programs/getent/program.ts';
import { program as gh } from './programs/gh/program.ts';
import { program as git } from './programs/git/program.ts';
import { program as id } from './programs/id/program.ts';
import { program as ioreg } from './programs/ioreg/program.ts';
import { program as launchctl } from './programs/launchctl/program.ts';
import { program as lsof } from './programs/lsof/program.ts';
import { program as mkdir } from './programs/mkdir/program.ts';
import { program as nc } from './programs/nc/program.ts';
import { program as netstat } from './programs/netstat/program.ts';
import { program as npm } from './programs/npm/program.ts';
import { program as nproc } from './programs/nproc/program.ts';
import { program as pmset } from './programs/pmset/program.ts';
import { program as printenv } from './programs/printenv/program.ts';
import { program as rm } from './programs/rm/program.ts';
import { program as ss } from './programs/ss/program.ts';
import { program as stat } from './programs/stat/program.ts';
import { program as sysctl } from './programs/sysctl/program.ts';
import { program as systemctl } from './programs/systemctl/program.ts';
import { program as tailscale } from './programs/tailscale/program.ts';
import { program as tart } from './programs/tart/program.ts';
import { program as truth } from './programs/true/program.ts';
import { program as uname } from './programs/uname/program.ts';

// value: the doubles of the programs spwn runs on a machine, one line each; a double never names another.

export const doubled: readonly Program[] = [
    aptGet,
    brew,
    caffeinate,
    cat,
    curl,
    date,
    defaults,
    df,
    dpkgQuery,
    du,
    getent,
    gh,
    git,
    id,
    ioreg,
    launchctl,
    lsof,
    mkdir,
    nc,
    netstat,
    npm,
    nproc,
    pmset,
    printenv,
    rm,
    ss,
    stat,
    sysctl,
    systemctl,
    tailscale,
    tart,
    truth,
    uname,
];
