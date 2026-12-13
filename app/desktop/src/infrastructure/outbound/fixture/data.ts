// value: the demo's fixture, ported value for value from demo v9 final (src/js/data.js): the devices and machines, the
// value: Machinefiles of the Library, what each check found, the programs installed by hand, the extensions' levels,
// value: the rules and the journal. Its fields keep the demo's names, so a line here reads against its line there.

// value: one computer of the demo, a device (`host`) or a virtual machine on one.
export type Raw = {
    readonly addr: string;
    readonly agent?: 'ok' | 'silent';
    readonly color?: string;
    readonly cpu: number;
    readonly cpus: number;
    readonly disk: number;
    readonly host?: string;
    readonly ip?: string;
    readonly kind: 'host' | 'vm';
    readonly life?: 'always on' | 'kept' | 'temporary';
    readonly local?: number;
    readonly mem: number;
    readonly mf: string;
    readonly model?: string;
    readonly name?: string;
    readonly purpose: string;
    readonly reach?: 'away' | 'ok';
    readonly sys: 'linux' | 'macos';
    readonly sysmem?: number;
    readonly up: null | string;
    readonly user: string;
    readonly ver?: string;
    readonly vm?: string;
};

export const MACHINES: Readonly<Record<string, Raw>> = {
 'mac-mini':{kind:'host',name:'Mac mini',model:'M4 Pro',local:1,sys:'macos',cpus:14,mem:64,sysmem:9,disk:1000,reach:'ok',ver:'1.0.0-beta.5',mf:'host',user:'you',up:'12 d',purpose:'Runs your machines at home, day and night',addr:'mac-mini.tailnet',cpu:17},
 'macbook-pro':{kind:'host',name:'MacBook Pro',model:'M3 Max',sys:'macos',cpus:16,mem:36,sysmem:11,disk:1000,reach:'ok',ver:'1.0.0-beta.5',mf:'host',user:'you',up:'4 d',purpose:'Your laptop; it runs a machine while it is open',addr:'macbook-pro.tailnet',cpu:17},
 'mac-mini-old':{kind:'host',name:'Mac mini (old)',model:'M2',sys:'macos',cpus:8,mem:16,sysmem:6,disk:500,reach:'away',ver:'1.0.0-beta.3',mf:'host',user:'the old cluster',up:null,purpose:'The old cluster, kept until it is moved',addr:'mac-mini-old.tailnet',cpu:0},
 'development-linux':{kind:'vm',host:'mac-mini',sys:'linux',life:'kept',vm:'running',agent:'ok',mem:16,cpus:8,disk:120,color:'--k1',cpu:22,up:'3 d',purpose:'Daily development: builds, gates and renders',mf:'webdev',user:'you and 3 agents',addr:'development-linux.spwn',ip:'192.168.64.39'},
 'development-macos':{kind:'vm',host:'mac-mini',sys:'macos',life:'kept',vm:'running',agent:'ok',mem:12,cpus:6,disk:90,color:'--k2',cpu:9,up:'7 h',purpose:'macOS builds and the Swift menu bar tests',mf:'macdev',user:'you',addr:'development-macos.spwn',ip:'192.168.64.41'},
 'tmp-bench4':{kind:'vm',host:'mac-mini',sys:'linux',life:'temporary',vm:'stopped',agent:'ok',mem:8,cpus:4,disk:40,color:'--k3',cpu:31,up:null,purpose:'Release bench for the Linux gate',mf:'bench',user:'the release gate',addr:'tmp-bench4.spwn',ip:'192.168.64.44'},
 'tmp-desktop1-build':{kind:'vm',host:'mac-mini',sys:'macos',life:'temporary',vm:'running',agent:'silent',mem:8,cpus:4,disk:80,color:'--k4',cpu:4,up:'2 d',purpose:'Release machine for the desktop build',mf:'bench',user:'the release gate',addr:'tmp-desktop1-build.spwn',ip:'192.168.64.47'},
 'web-server':{kind:'vm',host:'macbook-pro',sys:'linux',life:'always on',vm:'running',agent:'ok',mem:4,cpus:2,disk:30,color:'--k3',cpu:6,up:'21 d',purpose:'Serves the preview site on the tailnet',mf:'webserver',user:'your devices',addr:'web-server.spwn',ip:'192.168.64.12'},
 'studio-infrastructure':{kind:'vm',host:'mac-mini-old',sys:'linux',life:'always on',vm:'running',agent:'ok',mem:8,cpus:4,disk:60,color:'--rest',cpu:12,up:null,purpose:'The k3s cluster',mf:'webserver',user:'the old cluster',addr:'studio-infrastructure.spwn',ip:'10.0.0.8'}
};

// value: one Machinefile of the Library, as the demo writes it.
export type RawFile = {
    readonly acc: readonly (readonly [string, string])[];
    readonly d: string;
    readonly dirs: readonly string[];
    readonly disk: number;
    readonly file: string;
    readonly guard: readonly string[];
    readonly ic: string;
    readonly id: string;
    readonly launch?: number;
    readonly lic?: string;
    readonly life?: 'always on' | 'kept' | 'temporary';
    readonly mem: number;
    readonly n: string;
    readonly progs: readonly (readonly [string, string])[];
    readonly ship?: number;
    readonly sys: 'linux' | 'macos';
    readonly tags: readonly string[];
    readonly work?: readonly (readonly [string, string, string, string])[];
};

export const SECTORS: readonly string[] = ['Dev', 'Design', 'Video', 'Finance', 'Support', 'Sales', 'Research', 'Ops'];

export const FILES: readonly RawFile[] = [
 {id:'webdev',n:"Software developer's computer",ic:'code',sys:'linux',mem:16,disk:120,ship:1,launch:1,tags:['Dev','github','docker','linux'],d:'Clones, builds, tests and opens pull requests.',progs:[['git','2.47'],['GitHub CLI','latest'],['Node','latest 24'],['Bun','1.3'],['uv','0.5'],['Docker','27'],['Claude Code','latest']],acc:[['github','GitHub'],['npm','npm'],['model','Model provider']],dirs:['~/work','~/scratch','~/.cache/agent'],work:[['docker','Docker','Answers','docker info'],['egress','Outbound network','Listed hosts only','spwn egress --check']],guard:['A deploy key for one repository','It can only open pull requests','A warm dependency cache'],file:'@spwn/software-developer.yaml'},
 {id:'support',n:'Customer support computer',ic:'headset',sys:'linux',mem:4,disk:20,ship:1,launch:1,tags:['Support','helpdesk','browser-profile','web-apps'],d:'The help desk, inbox and knowledge base, signed in.',progs:[['Chromium','latest']],acc:[['helpdesk','Help desk'],['kb','Knowledge base'],['orders','Orders, read only'],['chat','Team chat']],dirs:['~/macros','~/policies','~/transcripts'],work:[['policies','Refund policies','Under 7 days old','find ~/policies -mtime -7'],['tz','Time zone','The support region','timedatectl']],guard:['Order data is read only','Sensitive replies stay drafts for a person'],lic:'A help-desk seat',file:'@spwn/customer-support.yaml'},
 {id:'analyst',n:"Data analyst's computer",ic:'chart',sys:'linux',mem:16,disk:80,ship:1,launch:1,tags:['Research','data','python','notebooks'],d:'Notebooks and a dashboard tool, the warehouse read only.',progs:[['uv','0.5'],['Jupyter','4'],['DuckDB','1.1'],['dbt','1.9'],['Metabase','0.52']],acc:[['warehouse','Warehouse, read only'],['bi','Dashboard tool'],['github','GitHub']],dirs:['~/data/raw','~/data/work','~/reports','~/notebooks'],work:[['wh','Warehouse','Answers select 1','duckdb -c "select 1"'],['raw','Raw data folder','Read only','stat ~/data/raw']],guard:['A read-only database role','A memory limit per notebook'],file:'@spwn/data-analyst.yaml'},
 {id:'books',n:"Bookkeeper's computer",ic:'calc',sys:'linux',mem:4,disk:40,ship:1,launch:1,tags:['Finance','accounting','encrypted','web-apps'],d:'Books, bank feeds and receipts, reconciled daily.',progs:[['Chromium','latest'],['LibreOffice','24'],['OCR tools','latest']],acc:[['ledger','Accounting'],['bank','Bank, read only'],['receipts','Receipts inbox']],dirs:['~/clients','~/exports'],work:[['feed','Bank feed','Refreshed within 24 h','spwn check bank-feed'],['backup','Last export','Backed up within 24 h','spwn check backup ~/exports']],guard:['Payments and filings wait for a person','Bank files land in one locked folder'],lic:'An accounting subscription',file:'@spwn/bookkeeper.yaml'},
 {id:'video',n:"Video editor's computer",ic:'film',sys:'macos',mem:16,disk:200,ship:1,launch:1,tags:['Video','macos','resolve','ffmpeg'],d:'Footage in, a finished cut out.',progs:[['DaVinci Resolve','21.1'],['ffmpeg','7'],['HandBrake','1.9']],acc:[['stock','Stock footage'],['youtube','YouTube Studio'],['drive','Delivery drive']],dirs:['~/Footage/raw','~/Footage/proxies','~/Projects','~/Exports'],work:[['scratch','Free disk','Over 100 GB','df -h ~'],['raw','Raw footage folder','Read only','stat ~/Footage/raw']],guard:['Raw footage is read only','Edits by timeline files when Studio is absent'],lic:'DaVinci Resolve Studio, for its agent link',file:'@spwn/video-editor.yaml'},
 {id:'sdr',n:'Sales prospecting computer',ic:'telescope',sys:'linux',mem:4,disk:20,ship:1,tags:['Sales','crm','outreach','web-apps'],d:'Finds leads, writes first emails, logs the CRM.',progs:[['Chromium','latest']],acc:[['crm','CRM'],['mail','Mailbox'],['cal','Calendar']],dirs:['~/lists','~/sequences','~/call-notes'],work:[['dkim','Sending domain','SPF and DKIM set','dig txt'],['cap','Daily sends','Under the cap','spwn check send-cap']],guard:['A daily send limit','A person approves each new template'],lic:'Sales Navigator and enrichment',file:'@spwn/sales-prospecting.yaml'},
 {id:'research',n:"Researcher's computer",ic:'search',sys:'linux',mem:8,disk:40,ship:1,tags:['Research','web-apps','pdf','notes'],d:'Reads the web, writes a sourced brief.',progs:[['Chromium','latest'],['Zotero','7'],['pandoc','3.5'],['Obsidian','latest']],acc:[['news','News subscriptions'],['notes','Cloud notes']],dirs:['~/sources','~/notes','~/briefs'],work:[['src','Every brief','Has its sources','spwn check sources ~/briefs']],guard:['Every visited address is logged'],lic:'News and database subscriptions',file:'@spwn/researcher.yaml'},
 {id:'design',n:"Graphic designer's computer",ic:'pen',sys:'macos',mem:16,disk:100,ship:1,tags:['Design','macos','figma','brand'],d:'Design apps, brand folder and fonts, ready.',progs:[['Figma','latest'],['Inkscape','1.4'],['ImageMagick','7']],acc:[['figma','Figma'],['adobe','Adobe or Affinity'],['brand','Brand drive']],dirs:['~/Brand','~/Work','~/Exports'],work:[['fonts','Brand fonts','Installed','fc-list'],['brand','Brand folder','Matches its hash list','spwn check hashes ~/Brand']],guard:['The brand folder is read only','Exports is the only output'],lic:'Adobe or Affinity',file:'@spwn/graphic-designer.yaml'},
 {id:'legal',n:"Paralegal's computer",ic:'scale',sys:'macos',mem:8,disk:60,ship:1,tags:['Ops','legal','encrypted','macos'],d:'A locked-down desk for contracts and redlines.',progs:[['Microsoft Word','16'],['PDF tools','latest']],acc:[['practice','Practice management'],['filing','Court e-filing'],['mail','Mailbox']],dirs:['~/Matters','~/Templates','~/Redlines'],work:[['sync','Matter folders','Never synced outside','spwn check sync ~/Matters']],guard:['Every file read is logged','A person reviews before any filing'],lic:'Microsoft 365 and practice management',file:'@spwn/paralegal.yaml'},
 {id:'recruit',n:"Recruiter's computer",ic:'usersearch',sys:'linux',mem:4,disk:20,ship:1,tags:['Ops','hiring','crm','web-apps'],d:'Sourcing, outreach and the applicant tracker.',progs:[['Chromium','latest']],acc:[['ats','Applicant tracker'],['li','LinkedIn'],['mail','Mailbox']],dirs:['~/roles','~/resumes'],work:[['crit','Each role','Has its criteria','spwn check criteria ~/roles']],guard:['It ranks and drafts, never rejects'],lic:'LinkedIn Recruiter and an applicant tracker',file:'@spwn/recruiter.yaml'},
 {id:'qa',n:"QA tester's computer",ic:'bug',sys:'linux',mem:8,disk:60,ship:1,tags:['Dev','testing','playwright','browsers'],d:'Browsers, a recorder and a ticket per defect.',progs:[['Playwright','1.57'],['Chromium','latest'],['Firefox','latest']],acc:[['tracker','Bug tracker'],['staging','Staging app']],dirs:['~/specs','~/runs','~/recordings'],work:[['stg','Staging','Reachable','curl -fsS $STAGING'],['pii','Test data','No real personal data','spwn check pii ~/runs']],guard:['Staging credentials only, never production','Recording on by default'],file:'@spwn/qa-tester.yaml'},
 {id:'itadmin',n:"IT admin's computer",ic:'servercog',sys:'linux',mem:4,disk:30,ship:1,tags:['Ops','infra','ssh','audit'],d:'A jump box with consoles, runbooks and an audit log.',progs:[['Ansible','11'],['Terraform','1.10'],['kubectl','1.32']],acc:[['idp','Identity provider'],['cloud','Cloud, read only'],['mdm','Device management']],dirs:['~/runbooks','~/inventory','~/audit'],work:[['keys','SSH keys','In the vault, not on disk','spwn check keys'],['audit','Every command','Appends to the audit log','spwn check audit']],guard:['Read-only roles by default','Every write waits for a person'],file:'@spwn/it-admin.yaml'},
 {id:'macdev',n:"macOS app developer's computer",ic:'term',sys:'macos',mem:12,disk:90,tags:['Dev','macos','xcode'],d:'Xcode tools, Node and the Swift test bench.',progs:[['Node','latest 24'],['xcodes','1.6'],['GitHub CLI','latest'],['Claude Code','latest']],acc:[['github','GitHub']],dirs:['~/work'],guard:['It can only open pull requests'],file:'development-macos.yaml'},
 {id:'bench',n:'Build bench',ic:'wrench',sys:'linux',mem:8,disk:40,life:'temporary',tags:['Dev','ci','temporary'],d:'A clean machine the release gate builds on, then throws away.',progs:[['Node','latest 24'],['Bun','1.3'],['Docker','27']],acc:[],dirs:['~/build'],guard:['No account signed in','Deleted after the gate'],file:'bench.yaml'},
 {id:'webserver',n:'Small web server',ic:'server',sys:'linux',mem:4,disk:30,life:'always on',tags:['Ops','caddy','always-on'],d:'Serves a site to your own devices, and restarts itself.',progs:[['Caddy','2.8']],acc:[],dirs:['~/site'],guard:['One port, on your tailnet only'],file:'web-server.yaml'},
 {id:'host',n:'Spwn device',ic:'host',sys:'macos',mem:0,disk:0,tags:['spwn'],d:'A computer of yours that runs machines: secured, awake when needed, its virtualization set.',progs:[['Spwn engine','1.0'],['Tailscale','1.80']],acc:[],dirs:[],guard:['Room kept for macOS itself'],file:'@spwn/device-macos.yaml'}
];

// value: what each check found when it differs from "pass", by `machine:setting`.
export const FOUND: Readonly<Record<string, { readonly have: string; readonly kind?: 'Install' | 'Update'; readonly want?: string }>> = {
 'development-linux:github':{have:'Signed out since yesterday'},
 'development-macos:p:Node':{have:'24.10',want:'24.11.1',kind:'Update'},
 'development-macos:p:xcodes':{have:'missing',want:'1.6',kind:'Install'},
 'mac-mini:diskfree':{have:'14 % free'},
 'macbook-pro:updates':{have:'macOS 26.2 waits since Dec 9'}
};

// value: programs installed by hand and not declared: shown apart, never counted as drift.
export const EXTRA: Readonly<Record<string, readonly { readonly have: string; readonly name: string }[]>> = {'development-macos':[{name:'ripgrep',have:'14.1'}]};

// value: one extension and its values at each level, as the demo writes them.
export type RawExtension = {
    readonly all?: string;
    readonly hostOnly?: number;
    readonly hosts?: Readonly<Record<string, string>>;
    readonly ic: string;
    readonly id: string;
    readonly name: string;
    readonly here?: Readonly<Record<string, string>>;
    readonly tab?: string;
};

export const EXTENSIONS: readonly RawExtension[] = [
 {id:'passwords',name:'Passwords',ic:'lock',all:'One vault, 14 items'},
 {id:'accounts',name:'Accounts',ic:'key',all:'GitHub and npm, from the vault',here:{'development-linux':'Its own GitHub sign-in','tmp-bench4':'None: a bench signs in to nothing','tmp-desktop1-build':'None: a bench signs in to nothing'}},
 {id:'usage',name:'Usage',ic:'pulse',all:'Every 2 s while watched, 60 s otherwise',tab:'usage'},
 {id:'storage',name:'Storage',ic:'disk',all:'Read every 5 min',tab:'storage'},
 {id:'network',name:'Network',ic:'net',all:'Tailnet only, no public port',hosts:{'mac-mini-old':'Tailnet only, SSH from the old cluster'},here:{'web-server':'Port 8080 shared on the tailnet'},tab:'network'},
 {id:'awake',name:'Keep awake',ic:'moon',hostOnly:1,all:'While machines run',hosts:{'mac-mini':'Until 18:00, then while machines run','macbook-pro':'While it is plugged in'}},
 {id:'virtual',name:'Virtualization',ic:'cube',hostOnly:1,all:'Keep 8 GB for macOS',hosts:{'mac-mini':'Keep 9 GB for macOS','macbook-pro':'Keep 11 GB for macOS','mac-mini-old':'Keep 6 GB for macOS'}},
 {id:'backups',name:'Backups',ic:'save',here:{'mac-mini':'Time Machine, every hour','development-linux':'Every night at 03:00, 7 kept','web-server':'Every hour, 24 kept'},tab:'backups'},
 {id:'servers',name:'Servers',ic:'server',here:{'web-server':'Checked every 30 s','studio-infrastructure':'Checked every 30 s'},tab:'servers'}
];

// value: the instants the demo's rules and journal are said from: its clock, and last night's 03:00.
export type At = { readonly night: number; readonly now: number };

export type RawRule = {
    readonly k: 'Blocks' | 'Reports' | 'Takes action';
    readonly last: null | { readonly n: number; readonly retried?: number; readonly t: number };
    readonly on: number;
    readonly s: string;
};

export const rulesAt = (at: At): readonly RawRule[] => [
 {s:'A machine that differs from its Machinefile raises a need.',k:'Reports',on:1,last:{t:at.night+31*60e3,n:9}},
 {s:'Security updates are installed every night.',k:'Takes action',on:1,last:{t:at.night+12*60e3,n:6,retried:1}},
 {s:'A build bench older than a day is deleted.',k:'Takes action',on:1,last:{t:at.night+36*60e3,n:2}},
 {s:'A device under 15 % of free disk blocks a spawn.',k:'Blocks',on:1,last:{t:at.now-48*60e3,n:1}},
 {s:'A build bench never receives an account from the vault.',k:'Blocks',on:1,last:null},
 {s:'Unused system images are freed every Sunday.',k:'Takes action',on:0,last:null}
];

export const UPKEEP_AT = '03:00';

export type RawEntry = {
    readonly d: number;
    readonly night?: number;
    readonly res?: 'retried';
    readonly rule?: number;
    readonly t: number;
    readonly what: string;
    readonly where: string;
    readonly who: string;
};

export const journalAt = (at: At): readonly RawEntry[] => [
 {t:at.now-6*60e3,who:'You',what:'Opened a terminal',where:'development-linux',d:900},
 {t:at.now-48*60e3,who:'You',what:'Spawned a machine',where:'tmp-bench4',d:52000,rule:3},
 {t:at.now-2.2*3600e3,who:'The release gate',what:'Stopped',where:'tmp-bench4',d:4100},
 {t:at.night+40*60e3,who:'Nightly upkeep',what:'Deleted a bench older than a day',where:'tmp-bench3',d:3200,night:1,rule:2},
 {t:at.night+36*60e3,who:'Nightly upkeep',what:'Deleted a bench older than a day',where:'tmp-bench2',d:2900,night:1,rule:2},
 {t:at.night+31*60e3,who:'Nightly upkeep',what:'Checked every Machinefile',where:'9 machines',d:41000,night:1,rule:0},
 {t:at.night+22*60e3,who:'Nightly upkeep',what:'Backed up',where:'development-linux',d:184000,night:1},
 {t:at.night+12*60e3,who:'Nightly upkeep',what:'Installed security updates; one failed, then passed on retry',where:'web-server',d:61000,night:1,rule:1,res:'retried'},
 {t:at.night-3*3600e3,who:'You',what:'Applied its Machinefile',where:'web-server',d:22000},
 {t:at.night-5*3600e3,who:'An agent',what:'Restarted',where:'development-linux',d:14000}
];
