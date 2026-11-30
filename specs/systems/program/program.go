package program

import (
	"fmt"
	"io/fs"
	"maps"
	"net/netip"
	"path"
	"slices"
	"strconv"
	"strings"
	"time"
)

// value: what a system holds that a program reads and writes: its files, each by its absolute path, the folders made
// that hold no file, the home of the one user a machine has, the folder a command run on the machine starts in, and
// the files whose lock a process that lives holds, each by its path; the accounts it knows besides that user, and the owner and the mode of each path that is not that
// user's or not laid as that user lays it; the packages its package manager holds, each by its name and version, and
// those of them its archive holds a newer version of; and
// the services its service manager knows, each by its unit's name; and the account a Mac logs in at its start, none
// for one that asks; the casks Homebrew holds; the name the node is reached at on the tailnet it is signed in to, none
// for a node signed in to none, and what the tailnet is served, each target by the port it is served on; and the hardware its kernel reports at work; and, of the services a program signs in to over the network, the
// account each token is taken as, a token they do not name being one they refuse; and the number of the machine's
// user, the moment its clock says, how it is powered, and the jobs its job manager holds for that user, each by its
// label; and the TCP ports its programs listen on, each at its address. Two programs meet here and nowhere else.
type State struct {
	UID        int
	Moment     time.Time
	Power      Power
	Jobs       map[string]Job
	LoginUser  string
	Home       string
	Workdir    string
	Files      map[string]string
	Folders    map[string]bool
	Held       []string
	Users      []User
	Owners     map[string]string
	Modes      map[string]fs.FileMode
	Packages   map[string]string
	Upgradable []string
	Services   map[string]Service
	Casks      []string
	Node       string
	Shares     map[Port]Target
	Hardware   Hardware
	Signed     map[string]string
	Listening  []Listener
}

// value: a TCP port a program of the machine listens on, and the address it listens at: `0.0.0.0` or `::` for every
// interface of its family, a loopback, the machine's address on the tailnet or on the network around it; and, for a
// program that speaks HTTP, the status it answers every request with, none for one that speaks no HTTP.
type Listener struct {
	Address string
	Port    Port
	HTTP    int
}

// invariant: a listener a case starts listens at the address and the port it is given, and answers HTTP with the
// `STATUS` it is given, if any, from 100 to 599; nothing else is given, and it listens only where nothing listens on
// that address and port yet.
func Listen(state State, env map[string]string) (State, bool) {
	port, err := strconv.ParseUint(env["PORT"], 10, 16)
	address, unparsed := netip.ParseAddr(env["ADDRESS"])
	listener := Listener{Address: env["ADDRESS"], Port: Port(port)}
	given := 2
	if status, said := env["STATUS"]; said {
		http, bad := strconv.Atoi(status)
		if bad != nil || http < 100 || http > 599 {
			return state, false
		}
		listener.HTTP, given = http, 3
	}
	taken := slices.ContainsFunc(state.Listening, func(l Listener) bool { return l.Address == listener.Address && l.Port == listener.Port })
	if len(env) != given || err != nil || port == 0 || unparsed != nil || address.Zone() != "" || address.String() != env["ADDRESS"] || taken {
		return state, false
	}
	state.Listening = append(slices.Clone(state.Listening), listener)
	return state, true
}

// value: the listener a connection to the loopback of IPv4 at that port reaches: one at `127.0.0.1`, or at `0.0.0.0`,
// which listens on every interface of that family.
func (s State) Loopback(port Port) (Listener, bool) {
	at := slices.IndexFunc(s.Listening, func(l Listener) bool {
		return l.Port == port && (l.Address == "127.0.0.1" || l.Address == "0.0.0.0")
	})
	if at < 0 {
		return Listener{}, false
	}
	return s.Listening[at], true
}

// value: the listeners in the order a system lists them in the models: by port, then by address.
func (s State) Listeners() []Listener {
	sorted := slices.Clone(s.Listening)
	slices.SortFunc(sorted, func(a, b Listener) int {
		if a.Port != b.Port {
			return int(a.Port) - int(b.Port)
		}
		return strings.Compare(a.Address, b.Address)
	})
	return sorted
}

// value: the machine at work as its kernel reports it: the name of its kernel, its processors, its load over one, five
// and fifteen minutes, its memory, the disk its root folder is on and, on a Mac, the volume its data is on, none for
// a system that has no such volume; then what it wrote to its disks and what its network received since it started.
// Every size is in bytes.
type Hardware struct {
	Kernel     string
	Processors int
	Load       [3]float64
	Memory     Memory
	Root       Disk
	Data       Disk
	Written    int64
	Received   int64
}

// value: how a machine is powered: whether it has a battery, its charge in percent, and whether it draws from it now.
type Power struct {
	Battery   bool
	Percent   int
	OnBattery bool
}

// value: one job a job manager holds for the machine's user: the process it runs now, none when it waits, and the
// status its last run exited with.
type Job struct {
	PID  int
	Exit int
}

// value: the memory of a machine: all of it, and what the system could hand a program now.
type Memory struct {
	Total, Available int64
}

// value: the disk a folder is on: its size and what is used of it.
type Disk struct {
	Size, Used int64
}

// value: one service a system's service manager knows: whether it runs now, and whether it starts with the system.
type Service struct {
	Activity Activity
	Startup  Startup
}

// value: whether a service runs now, in the word `systemctl is-active` prints.
type Activity string

const (
	Active   Activity = "active"
	Inactive Activity = "inactive"
)

// value: whether a service starts with the system, in the word `systemctl is-enabled` prints.
type Startup string

const (
	Enabled  Startup = "enabled"
	Disabled Startup = "disabled"
)

// value: a TCP port of a machine, as a share serves it on the tailnet or reaches it on the machine, or as a process
// listens on it.
type Port uint16

// value: what a port the tailnet is served on reaches: a port of the machine's own loopback, over HTTP; whether the
// internet reaches it too, by Funnel, or the tailnet alone; and whether the tailnet is served it over plain http
// rather than https.
type Target struct {
	Port   Port
	Funnel bool
	Plain  bool
}

// value: the target as `tailscale serve` names it.
func (t Target) String() string {
	return fmt.Sprintf("http://127.0.0.1:%d", t.Port)
}

// value: who owns a path: the machine's user, whose name no case says, or an account the state names.
type Owner struct {
	account string
	user    bool
}

// value: the owner of every path the state names no owner of.
var MachineUser = Owner{user: true}

// value: the owner that is the account of that name.
func Account(name string) Owner {
	return Owner{account: name}
}

// value: the name of the account that owns, and false for the machine's user, whose name no case says.
func (o Owner) Account() (string, bool) {
	return o.account, !o.user
}

// value: the owner as a person reads it.
func (o Owner) String() string {
	if o.user {
		return "the machine's user"
	}
	return o.account
}

// value: one account of a system: its name, its number, its login shell and its home.
type User struct {
	Name  string
	UID   int
	Shell string
	Home  string
}

// value: the state, with its login account and files, folders, locks, accounts, owners, modes, packages and services of
// its own, so that what one run writes is never seen by the state it started from.
func (s State) Clone() State {
	return State{
		UID: s.UID, Moment: s.Moment, Power: s.Power, Jobs: maps.Clone(s.Jobs),
		LoginUser: s.LoginUser, Home: s.Home, Workdir: s.Workdir, Files: maps.Clone(s.Files), Folders: maps.Clone(s.Folders), Held: slices.Clone(s.Held),
		Users: slices.Clone(s.Users), Owners: maps.Clone(s.Owners), Modes: maps.Clone(s.Modes), Packages: maps.Clone(s.Packages),
		Upgradable: slices.Clone(s.Upgradable), Services: maps.Clone(s.Services), Casks: slices.Clone(s.Casks), Node: s.Node, Shares: maps.Clone(s.Shares),
		Hardware: s.Hardware, Signed: maps.Clone(s.Signed), Listening: slices.Clone(s.Listening),
	}
}

// invariant: a path the state names no owner of is the machine's user's, whose name no case says, since a real run's
// guest names its user after the account that made it: the owner is then MachineUser.
func (s State) Owner(at string) Owner {
	if name, named := s.Owners[path.Clean(at)]; named {
		return Account(name)
	}
	return MachineUser
}

// invariant: a path the state names no mode of has the mode the machine's user lays it with, the umask 0002 a guest's
// account runs with: 0664 for a file, 0775 for a folder.
func (s State) Mode(at string) fs.FileMode {
	at = path.Clean(at)
	if mode, named := s.Modes[at]; named {
		return mode
	}
	if _, file := s.Files[at]; file {
		return 0o664
	}
	return fs.ModeDir | 0o775
}

// invariant: a path is there when it is a file, a folder the state holds, or a path whose owner the state names.
func (s State) Exists(at string) bool {
	at = path.Clean(at)
	_, file := s.Files[at]
	_, owned := s.Owners[at]
	return file || owned || s.Holds(at)
}

// invariant: a folder is there when it is the home or holds it, when it was made, or when a file is under it.
func (s State) Holds(folder string) bool {
	folder = path.Clean(folder)
	if folder == s.Home || strings.HasPrefix(s.Home+"/", folder+"/") || folder == "/" || s.Folders[folder] {
		return true
	}
	for file := range s.Files {
		if strings.HasPrefix(file, folder+"/") {
			return true
		}
	}
	return false
}

// value: a process a case starts before its first run, by the word the case names it with and the variables it is
// given: what it leaves in the state while it lives, or false for a state it cannot start from.
type Process func(state State, env map[string]string) (State, bool)

// value: what a program answers to one run: its streams, byte for byte, and its exit status. Unproven is the answer of
// a claim to a run of its shape that no case has said, from a state no case laid: the run is then an error, never a
// guess.
type Answer struct {
	Stdout   string
	Stderr   string
	Exit     int
	Unproven bool
}

// value: who a run runs as: the machine's user, as every run does, or root, behind `sudo -n`, which a real run
// reaches inside a guest the runner marked and nowhere else.
type Caller int

const (
	AsUser Caller = iota
	AsRoot
)

// value: one shape of a run a model answers, written as a person types it, a word in angle brackets standing for any
// word that is no option; who it runs as; and what the program answers to it, from the words it was given. Keyed is a
// run whose output is JSON with the members of each object in an order the program draws each time: it is read in
// the order Keyed gives, on the model and from the real program alike.
type Claim struct {
	Shape  string
	As     Caller
	Answer func(state State, words map[string]string, stdin string) (Answer, State)
	Keyed  bool
}

// invariant: a JSON stream written one member a line reads the same whatever order its objects' members came in once
// the lines of each object are in the order of their text, each but the last closed by its comma. A line that opens an
// object or a list inside a member is left where it is, with the members around it.
func Keyed(stream string) string {
	lines := strings.Split(stream, "\n")
	for open := 0; open < len(lines); open++ {
		if !strings.HasSuffix(lines[open], "{") {
			continue
		}
		end := open + 1
		for end < len(lines) && !strings.HasPrefix(strings.TrimSpace(lines[end]), "}") && !strings.HasSuffix(lines[end], "{") && !strings.HasSuffix(lines[end], "[") {
			end++
		}
		if end == len(lines) || !strings.HasPrefix(strings.TrimSpace(lines[end]), "}") {
			continue
		}
		members := lines[open+1 : end]
		for i := range members {
			members[i] = strings.TrimSuffix(members[i], ",")
		}
		slices.Sort(members)
		for i := range members[:max(len(members)-1, 0)] {
			members[i] += ","
		}
		open = end
	}
	return strings.Join(lines, "\n")
}

// value: one program, as a function of the state: the shapes of the runs it answers, what it reads of a state, which
// is what an undo is held to, nil for a program that reads nothing, and the variables a case of it sets beside the
// home, each pointing under the working directory, for a program that finds its files by a variable of its own; and
// the processes a case of it may start before its first run, by their words.
type Model struct {
	Program string
	Claims  []Claim
	Observe func(state State) []string
	Env     []string
	Serves  map[string]Process
}

// value: the shape a run takes, said with the program first, as a case and a failure name it, and behind `sudo -n`
// for a run as root.
func (c Claim) Name(program string) string {
	named := strings.TrimSpace(program + " " + c.Shape)
	if c.As == AsRoot {
		return "sudo -n " + named
	}
	return named
}

// invariant: a run matches a shape word for word: a literal is the same word, a word in angle brackets is any word
// that does not open with a dash, and the counts are equal.
func (c Claim) Match(args []string) (map[string]string, bool) {
	shape := strings.Fields(c.Shape)
	if len(shape) != len(args) {
		return nil, false
	}
	words := map[string]string{}
	for i, part := range shape {
		switch {
		case strings.HasPrefix(part, "<") && strings.HasSuffix(part, ">"):
			if strings.HasPrefix(args[i], "-") {
				return nil, false
			}
			words[strings.Trim(part, "<>")] = args[i]
		case part != args[i]:
			return nil, false
		}
	}
	return words, true
}
