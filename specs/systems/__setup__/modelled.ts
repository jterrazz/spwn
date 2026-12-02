import type { Model } from './program.ts';
import { model as aptGet } from './programs/apt-get/model.ts';
import { model as brew } from './programs/brew/model.ts';
import { model as caffeinate } from './programs/caffeinate/model.ts';
import { model as cat } from './programs/cat/model.ts';
import { model as curl } from './programs/curl/model.ts';
import { model as date } from './programs/date/model.ts';
import { model as defaults } from './programs/defaults/model.ts';
import { model as df } from './programs/df/model.ts';
import { model as dpkgQuery } from './programs/dpkg-query/model.ts';
import { model as du } from './programs/du/model.ts';
import { model as getent } from './programs/getent/model.ts';
import { model as gh } from './programs/gh/model.ts';
import { model as git } from './programs/git/model.ts';
import { model as id } from './programs/id/model.ts';
import { model as ioreg } from './programs/ioreg/model.ts';
import { model as launchctl } from './programs/launchctl/model.ts';
import { model as lsof } from './programs/lsof/model.ts';
import { model as mkdir } from './programs/mkdir/model.ts';
import { model as nc } from './programs/nc/model.ts';
import { model as netstat } from './programs/netstat/model.ts';
import { model as npm } from './programs/npm/model.ts';
import { model as nproc } from './programs/nproc/model.ts';
import { model as pmset } from './programs/pmset/model.ts';
import { model as printenv } from './programs/printenv/model.ts';
import { model as rm } from './programs/rm/model.ts';
import { model as ss } from './programs/ss/model.ts';
import { model as stat } from './programs/stat/model.ts';
import { model as sysctl } from './programs/sysctl/model.ts';
import { model as systemctl } from './programs/systemctl/model.ts';
import { model as tailscale } from './programs/tailscale/model.ts';
import { model as tart } from './programs/tart/model.ts';
import { model as truth } from './programs/true/model.ts';
import { model as uname } from './programs/uname/model.ts';

// value: the models of the programs spwn runs on a machine, one line each; a model never names another.

export const modelled: readonly Model[] = [
    aptGet(),
    brew(),
    caffeinate(),
    cat(),
    curl(),
    date(),
    defaults(),
    df(),
    dpkgQuery(),
    du(),
    getent(),
    gh(),
    git(),
    id(),
    ioreg(),
    launchctl(),
    lsof(),
    mkdir(),
    nc(),
    netstat(),
    npm(),
    nproc(),
    pmset(),
    printenv(),
    rm(),
    ss(),
    stat(),
    sysctl(),
    systemctl(),
    tailscale(),
    tart(),
    truth(),
    uname(),
];
