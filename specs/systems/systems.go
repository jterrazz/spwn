package systems

import (
	"embed"
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
	"time"

	"spwn.sh/specs/systems/program"
	aptget "spwn.sh/specs/systems/programs/apt-get"
	"spwn.sh/specs/systems/programs/brew"
	"spwn.sh/specs/systems/programs/caffeinate"
	"spwn.sh/specs/systems/programs/cat"
	"spwn.sh/specs/systems/programs/curl"
	"spwn.sh/specs/systems/programs/date"
	"spwn.sh/specs/systems/programs/defaults"
	"spwn.sh/specs/systems/programs/df"
	dpkgquery "spwn.sh/specs/systems/programs/dpkg-query"
	"spwn.sh/specs/systems/programs/du"
	"spwn.sh/specs/systems/programs/getent"
	"spwn.sh/specs/systems/programs/gh"
	"spwn.sh/specs/systems/programs/git"
	"spwn.sh/specs/systems/programs/id"
	"spwn.sh/specs/systems/programs/ioreg"
	"spwn.sh/specs/systems/programs/launchctl"
	"spwn.sh/specs/systems/programs/lsof"
	"spwn.sh/specs/systems/programs/mkdir"
	"spwn.sh/specs/systems/programs/nc"
	"spwn.sh/specs/systems/programs/netstat"
	"spwn.sh/specs/systems/programs/npm"
	"spwn.sh/specs/systems/programs/nproc"
	"spwn.sh/specs/systems/programs/pmset"
	"spwn.sh/specs/systems/programs/printenv"
	"spwn.sh/specs/systems/programs/rm"
	"spwn.sh/specs/systems/programs/ss"
	"spwn.sh/specs/systems/programs/stat"
	"spwn.sh/specs/systems/programs/sysctl"
	"spwn.sh/specs/systems/programs/systemctl"
	"spwn.sh/specs/systems/programs/tailscale"
	"spwn.sh/specs/systems/programs/tart"
	truth "spwn.sh/specs/systems/programs/true"
	"spwn.sh/specs/systems/programs/uname"
)

// value: the models of the programs spwn runs on a machine, one line each: a program is added with its folder and its
// line, and a model never names another.
var models = []program.Model{
	aptget.Model(),
	brew.Model(),
	caffeinate.Model(),
	cat.Model(),
	curl.Model(),
	date.Model(),
	defaults.Model(),
	df.Model(),
	dpkgquery.Model(),
	du.Model(),
	getent.Model(),
	gh.Model(),
	git.Model(),
	id.Model(),
	ioreg.Model(),
	launchctl.Model(),
	lsof.Model(),
	mkdir.Model(),
	nc.Model(),
	netstat.Model(),
	npm.Model(),
	nproc.Model(),
	pmset.Model(),
	printenv.Model(),
	rm.Model(),
	ss.Model(),
	stat.Model(),
	sysctl.Model(),
	systemctl.Model(),
	tailscale.Model(),
	tart.Model(),
	truth.Model(),
	uname.Model(),
}

// value: one system a machine runs, as a proof sees it: its name, said only in what it prints, the programs it has,
// and the state a fresh machine of it starts from.
type System struct {
	Name         string
	Capabilities []string
	Ground       program.State

	own []program.Model
}

// invariant: a program a proof makes up is a model of `program` declared in the proof's own folder, through the
// interface every model here is written with; the system has it beside its own programs, and it never stands for a
// program modelled here: a run of one is an error that names it.
func (s System) With(own ...program.Model) System {
	s.own = slices.Concat(s.own, own)
	s.Capabilities = slices.Clone(s.Capabilities)
	for _, model := range own {
		s.Capabilities = append(s.Capabilities, model.Program)
	}
	return s
}

// value: the model of a program on the system, its own first; a program a proof made up under the name of one
// modelled here is an error.
func (s System) model(name string) (program.Model, bool, error) {
	at := slices.IndexFunc(models, func(model program.Model) bool { return model.Program == name })
	if slices.ContainsFunc(s.own, func(model program.Model) bool { return model.Program == name }) {
		if at >= 0 {
			return program.Model{}, false, fmt.Errorf("`%s` is modelled by specs/systems: a proof models only a program it makes up", name)
		}
		at = slices.IndexFunc(s.own, func(model program.Model) bool { return model.Program == name })
		return s.own[at], true, nil
	}
	if at < 0 {
		return program.Model{}, false, nil
	}
	return models[at], true, nil
}

// value: the user every new machine has, on both systems.
const user = "admin"

// value: Ubuntu with Tailscale installed from Tailscale's own archive, signed in to no tailnet, whose `getent` and
// `stat` are GNU's; its user runs as root by `sudo -n`, asked no password; besides its user it knows root, the accounts
// file is root's; of the packages its image holds, git is the one the store installs, and its archive, read again
// before Tailscale was installed, holds a newer git; its ssh server runs, started by its socket, and the Tailscale daemon
// runs and starts with the system. Its kernel is Linux, on two processors, lightly loaded, with 4 GB of memory of
// which 3 are free, its root on the disk of every ground; since it started it wrote 2 GiB to its disks, and its
// network received 700 MiB. Its clock is at the moment of every ground.
func Ubuntu() System {
	return System{Name: "ubuntu-24.04", Capabilities: []string{"apt-get", "cat", "curl", "date", "df", "dpkg-query", "du", "getent", "gh", "git", "mkdir", "nc", "npm", "nproc", "printenv", "rm", "ss", "stat", "sudo", "systemctl", "tailscale", "true", "uname"}, Ground: program.State{
		Moment:     now,
		Home:       "/home/" + user,
		Workdir:    "/home/" + user,
		Files:      map[string]string{},
		Users:      []program.User{{Name: "root", UID: 0, Shell: "/bin/bash", Home: "/root"}},
		Owners:     map[string]string{"/etc/passwd": "root"},
		Modes:      map[string]fs.FileMode{"/etc/passwd": 0o644},
		Packages:   map[string]string{"git": "1:2.43.0-1ubuntu7.3", "tailscale": "1.104.7"},
		Upgradable: []string{"git"},
		Services: map[string]program.Service{
			"ssh":        {Activity: program.Active, Startup: program.Disabled},
			"tailscaled": {Activity: program.Active, Startup: program.Enabled},
		},
		Hardware: program.Hardware{
			Kernel: "Linux", Processors: 2, Load: [3]float64{0.52, 0.58, 0.59},
			Memory: program.Memory{Total: 4118327296, Available: 3221225472},
			Root:   root, Written: 2147483648, Received: 734003200,
		},
	}}
}

// value: macOS, which logs its user in at its start, with Homebrew and Tailscale, which serves its tailnet nothing. Its
// kernel is a Mac's, on eight processors, with 16 GB of memory of which 2 are free, its root on the disk of every
// ground and its data on a volume of the same disk, 12 GiB of it used; since it started it wrote 8 GiB to its disks,
// and its network received 1 GiB. It is a Mac with no battery, on its power adapter, whose first user is number 501
// and whose job manager holds no job of that user's.
func MacOS() System {
	return System{Name: "macos", Capabilities: []string{"brew", "caffeinate", "curl", "date", "defaults", "df", "du", "gh", "git", "id", "ioreg", "launchctl", "lsof", "mkdir", "netstat", "npm", "pmset", "printenv", "rm", "sysctl", "tailscale", "tart", "true", "uname"}, Ground: program.State{
		UID: 501, Moment: now, Jobs: map[string]program.Job{},
		LoginUser: user, Home: "/Users/" + user, Workdir: "/Users/" + user, Files: map[string]string{},
		Hardware: program.Hardware{
			Kernel: "Darwin", Processors: 8, Load: [3]float64{1.62, 1.83, 1.98},
			Memory: program.Memory{Total: 17179869184, Available: 2147483648},
			Root:   root, Data: program.Disk{Size: root.Size, Used: 12884901888}, Written: 8589934592, Received: 1073741824,
		},
	}}
}

// value: the disk the root of a fresh machine is on, of either system: 31 GB, of which 5 are used. It is one disk so
// that a case of `df`, which runs on every system that has it, reads one line.
var root = program.Disk{Size: 31025332224, Used: 4978831360}

// value: the moment the clock of a fresh machine says, of either system.
var now = time.Date(2026, time.November, 30, 14, 2, 0, 0, time.UTC)

// value: every system there is a fake of, in the order a proof runs them.
func All() []System {
	return []System{Ubuntu(), MacOS()}
}

// value: the models, for the checks that hold them to their cases.
func Models() []program.Model {
	return slices.Clone(models)
}

// value: whether the system has every program a case or a step needs.
func (s System) Has(needs []string) bool {
	return !slices.ContainsFunc(needs, func(need string) bool { return !slices.Contains(s.Capabilities, need) })
}

// value: whether the system runs a case of the program: it has the program, and the kernel the case needs, if it
// names one.
func (s System) Runs(program string, c Case) bool {
	return s.Has([]string{program}) && (c.Kernel == "" || strings.EqualFold(c.Kernel, s.Ground.Hardware.Kernel))
}

// value: one fake machine of a system: its state as runs leave it, and the claims they answered by.
type Machine struct {
	System System
	State  program.State
	Ran    []string
}

// value: a fresh machine of the system, with the files of a ground laid under the home of its user, each by its path
// there.
func (s System) Boot(ground map[string]string) *Machine {
	state := s.Ground.Clone()
	for name, content := range ground {
		state.Files[s.Ground.Home+"/"+name] = content
	}
	return &Machine{System: s, State: state}
}

//go:embed all:programs
var programsFolder embed.FS

// value: every ground a case lays, named by its program and its folder under the `__fixtures__/` of the cases, as
// `git/signed`: what a machine already holds, as the real run of that case finds it, each file by its path under the
// home.
func Grounds() (map[string]map[string]string, error) {
	grounds := map[string]map[string]string{}
	folders, _ := fs.Glob(programsFolder, "programs/*/cases/__fixtures__/*")
	for _, folder := range folders {
		cases := path.Dir(path.Dir(folder))
		files, err := fixture(programsFolder, cases, "./__fixtures__/"+path.Base(folder)+"/")
		if err != nil {
			return nil, err
		}
		grounds[path.Base(path.Dir(cases))+"/"+path.Base(folder)] = files
	}
	return grounds, nil
}

// invariant: a run behind `sudo -n` is the run of its program as root, on a system that has `sudo`; `sudo` that may ask
// for a password is no run a proof makes, and is unproven.
func (m *Machine) Run(argv []string, stdin string) (program.Answer, error) {
	if len(argv) > 0 && argv[0] == "sudo" {
		if !m.System.Has(argv[:1]) {
			return program.Answer{}, fmt.Errorf("%s has no sudo: a step runs a program the system has", m.System.Name)
		}
		if len(argv) < 3 || argv[1] != "-n" {
			return program.Answer{}, unproven(argv, m.System.Name)
		}
		return m.run(program.AsRoot, argv, argv[2:], stdin)
	}
	return m.run(program.AsUser, argv, argv, stdin)
}

// invariant: a run is answered by the one claim of its program's model that matches it and runs as its caller. A
// program the system does not have, or a run no claim covers, is an error that names it, in the words it was run with:
// nothing answers what no case has said.
func (m *Machine) run(as program.Caller, named, argv []string, stdin string) (program.Answer, error) {
	if len(argv) == 0 {
		return program.Answer{}, fmt.Errorf("an empty run on %s", m.System.Name)
	}
	model, modelled, err := m.System.model(argv[0])
	switch {
	case err != nil:
		return program.Answer{}, err
	case !modelled:
		return program.Answer{}, unproven(named, m.System.Name)
	case !m.System.Has(argv[:1]):
		return program.Answer{}, fmt.Errorf("%s has no %s: a step runs a program the system has", m.System.Name, argv[0])
	}
	for _, claim := range model.Claims {
		if words, ok := claim.Match(argv[1:]); ok && claim.As == as {
			answer, next := claim.Answer(m.State, words, stdin)
			if answer.Unproven {
				return program.Answer{}, unproven(named, m.System.Name)
			}
			m.State = next
			m.Ran = append(m.Ran, claim.Name(model.Program))
			if claim.Keyed {
				answer.Stdout = program.Keyed(answer.Stdout)
			}
			return answer, nil
		}
	}
	return program.Answer{}, unproven(named, m.System.Name)
}

// invariant: a process a case starts is one its program's model names, started from the state the machine is in; a
// word no model names, or a state it cannot start from, is an error that names it.
func (m *Machine) Serve(name, word string, env map[string]string) error {
	model, modelled, err := m.System.model(name)
	if err != nil {
		return err
	}
	if !modelled || model.Serves[word] == nil {
		return fmt.Errorf("no model of %s starts a process called %s", name, word)
	}
	next, ok := model.Serves[word](m.State.Clone(), env)
	if !ok {
		return fmt.Errorf("nobody has proven what %s %s %v leaves on %s: add a case", name, word, env, m.System.Name)
	}
	m.State = next
	return nil
}

func unproven(argv []string, system string) error {
	return fmt.Errorf("nobody has proven what `%s` answers on %s: add a case", strings.Join(argv, " "), system)
}

// value: what each program of the system that reads the machine reads of its state, program by program.
func (m *Machine) Observe() map[string][]string {
	seen := map[string][]string{}
	for _, model := range slices.Concat(models, m.System.own) {
		if model.Observe != nil && m.System.Has([]string{model.Program}) {
			seen[model.Program] = model.Observe(m.State)
		}
	}
	return seen
}
