package replaced

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the fastest the fleet is listed again while it is watched.
const fastest = 30 * time.Second

// value: how long the engine answers a list again before it asks the released command line anew: the pause the
// desktop keeps between two asks of a page, so one read of a page, whatever its parts ask, runs one list.
const Fresh = 2 * time.Second

// value: the line that reads the machines of this Mac, as the released Spwn's own command line answers them, in its
// own process, writing nothing.
var roster = []string{"machines", "--this-mac", "--json"}

// value: where the released Spwn installs its command line in the owner's home, the one place it is ever run from.
const place = ".local/bin/station"

// value: the system's own `ssh`, the one a login is run by in every build but a proof's.
const SSH = "/usr/bin/ssh"

// value: where a proof that says so puts the `ssh` a login is run by instead, in the home, beside the command line.
const proved = ".local/bin/ssh"

// value: the options of every login: nothing is ever asked, a host key not pinned is refused and never pinned, no
// connection is shared, and a machine that does not answer is given up in five seconds. The rest is the block the
// released Spwn keeps in the owner's ssh configuration, which the options of the line win over.
var login = []string{"-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ControlMaster=no", "-o", "ConnectTimeout=5"}

// value: the machines the released Spwn runs on this Mac, read as the owner's own terminal reads them: listed by
// its command line, and logged into with `ssh` riding the block it keeps. The host holds no key and learns no
// address; it starts, stops and deletes nothing, since the machines are the released Spwn's.
type Host struct {
	Runner system.Runner
	// value: the door the command line and `ssh` are read through before each run, never running them.
	Installs system.Installs
	// value: the whole path of the owner's home, as the engine opened it.
	Home func(ctx context.Context) (string, error)
	// invariant: the owner's environment as the engine was given it; `station` and `ssh` are handed its PATH, HOME
	// and SSH_AUTH_SOCK, and nothing else of it.
	Env []string
	// value: how long a watch waits between two lists, never under thirty seconds; zero is thirty.
	Every time.Duration
	// value: the clock a watch waits on; nil is the computer's.
	After func(time.Duration) <-chan time.Time
	// value: how long a list is answered again before the command line is run again; zero runs it at every ask.
	Fresh time.Duration
	// value: the time a list is kept from; nil is the computer's.
	Now func() time.Time
	// value: whether a proof said the `ssh` a login is run by is the one at its place in the home, the engine's
	// account's, as the command line is; false in every other build, where it is the system's, root's.
	ProvedSSH bool

	mu      sync.Mutex
	running map[string]*sync.Mutex
	logged  *system.Installed

	listing sync.Mutex
	kept    []domain.Machine
	names   []string
	keptAt  time.Time
	read    *system.Installed
}

// value: the names of the owner's environment the two programs need: where they are found, the home whose ssh
// configuration and pins they read, and the key agent a login signs with.
var passed = []string{"PATH", "HOME", "SSH_AUTH_SOCK"}

// value: the longest a list and a login may take, each, whatever their caller waits.
const (
	listing = 10 * time.Second
	logging = time.Minute
)

// value: the owner's environment the two programs are handed, read by name: the passed names it holds, in their order.
func Owner(variable func(name string) (string, bool)) []string {
	var env []string
	for _, name := range passed {
		if value, set := variable(name); set {
			env = append(env, name+"="+value)
		}
	}
	return env
}

func (h *Host) env() []string {
	var env []string
	for _, pair := range h.Env {
		if name, _, _ := strings.Cut(pair, "="); slices.Contains(passed, name) {
			env = append(env, pair)
		}
	}
	return env
}

// invariant: the command line runs one list at a time, and an ask that comes while the last list is fresh is answered
// that list without a run; a list that failed is never kept.
func (h *Host) Machines(ctx context.Context) ([]domain.Machine, error) {
	fleet, _, err := h.fresh(ctx)
	return fleet, err
}

// value: every name of a machine of this Mac the command line lists, as it lists it, a name the engine's own words
// refuse included, which the fleet leaves out.
func (h *Host) Listed(ctx context.Context) ([]string, error) {
	_, names, err := h.fresh(ctx)
	return names, err
}

func (h *Host) fresh(ctx context.Context) ([]domain.Machine, []string, error) {
	now := h.Now
	if now == nil {
		now = time.Now
	}
	h.listing.Lock()
	defer h.listing.Unlock()
	if h.kept != nil && now().Sub(h.keptAt) < h.Fresh {
		return slices.Clone(h.kept), slices.Clone(h.names), nil
	}
	fleet, names, err := h.list(ctx)
	if err != nil {
		return nil, nil, err
	}
	h.kept, h.names, h.keptAt = append([]domain.Machine{}, fleet...), append([]string{}, names...), now()
	return fleet, names, nil
}

// invariant: the command line is never looked for by its name on a PATH, which an app opened from the Finder is
// handed without the home's folders and which another program may put a folder first on. It is the file at its place
// in the home the engine opened, its link followed when the released Spwn made it one, read through the door before
// every run and run by the absolute path of that file, with the fixed line and no shell: only when that file is the
// engine's account's own and no one else can change it or the folder it lies in, and while it is the file and the
// folder the first list read, by device and inode. Nothing at its place is a computer the released Spwn is not
// installed on, answered as no program and listing no machine. Anything else is refused in a sentence, and nothing runs.
func (h *Host) station(ctx context.Context) (string, error) {
	if h.Home == nil || h.Installs == nil {
		return "", errors.New("the released command line is not run: the engine opened no home")
	}
	home, err := h.Home(ctx)
	if err != nil {
		return "", fmt.Errorf("the released command line is not run: %w", err)
	}
	if !filepath.IsAbs(home) || filepath.Clean(home) != home {
		return "", fmt.Errorf("the released command line is not run: the home %s is no whole path", home)
	}
	at := filepath.Join(home, place)
	refused := func(why string) error { return fmt.Errorf("the released command line at %s is not run: %s", at, why) }
	found, there, err := h.Installs.Installed(ctx, at)
	switch {
	case err != nil:
		return "", refused(err.Error())
	case !there:
		return "", nil
	}
	if why := untrusted(found, system.Self); why != "" {
		return "", refused(why)
	}
	if h.read == nil {
		h.read = &found
	} else if found.File != h.read.File || found.Folder != h.read.Folder {
		return "", refused(at + " is not the file it was when the engine first read it")
	}
	return found.Path, nil
}

// invariant: a login is never run by an `ssh` looked for by its name on a PATH, which another program may put a
// folder first on. It is the system's own, `/usr/bin/ssh`, read through the door before every login and run by the
// absolute path of the file it leads to: only when that file and its folder are root's and no one else can change
// them, and while it is the file and the folder the first login read, by device and inode. A proof that says so runs
// the one at its place in the home instead, held to the engine's account as the command line is. Anything else,
// nothing at that place included, is refused in a sentence, and nothing runs.
func (h *Host) ssh(ctx context.Context) (string, error) {
	at, owner := SSH, system.Root
	if h.ProvedSSH {
		if h.Home == nil {
			return "", errors.New("the login program is not run: the engine opened no home")
		}
		home, err := h.Home(ctx)
		if err != nil {
			return "", fmt.Errorf("the login program is not run: %w", err)
		}
		at, owner = filepath.Join(home, proved), system.Self
	}
	refused := func(why string) error { return fmt.Errorf("the login program at %s is not run: %s", at, why) }
	if h.Installs == nil {
		return "", refused("the engine reads no program")
	}
	found, there, err := h.Installs.Installed(ctx, at)
	switch {
	case err != nil:
		return "", refused(err.Error())
	case !there:
		return "", refused("nothing is installed there")
	}
	if why := untrusted(found, owner); why != "" {
		return "", refused(why)
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.logged == nil {
		h.logged = &found
	} else if found.File != h.logged.File || found.Folder != h.logged.Folder {
		return "", refused(at + " is not the file it was when the engine first read it")
	}
	return found.Path, nil
}

// value: who a program and its folder must be owned by, in the words a refusal says.
var whose = map[system.Owner]string{system.Self: "the engine's account", system.Root: "root"}

func untrusted(found system.Installed, owner system.Owner) string {
	switch {
	case found.Owner != owner:
		return found.Path + " is not owned by " + whose[owner]
	case found.Permissions&0o022 != 0:
		return found.Path + " can be changed by others than its owner"
	case found.Permissions&0o111 == 0:
		return found.Path + " cannot be run"
	case found.FolderOwner != owner:
		return filepath.Dir(found.Path) + " is not owned by " + whose[owner]
	case found.FolderPermissions&0o022 != 0:
		return filepath.Dir(found.Path) + " can be changed by others than its owner"
	}
	return ""
}

// invariant: a machine whose name the engine's own words refuse never fails the list and is never missing from it: it
// is listed as the command line names it, saying why no act of this engine reaches it, and kept among the names listed.
func (h *Host) list(ctx context.Context) ([]domain.Machine, []string, error) {
	program, err := h.station(ctx)
	if err != nil || program == "" {
		return nil, nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, listing)
	defer cancel()
	ran, err := h.Runner.Run(ctx, system.Command{Program: program, Args: roster, Env: h.env(), Most: 4 << 20})
	if err != nil {
		return nil, nil, err
	}
	if ran.Exit != 0 {
		return nil, nil, fmt.Errorf("station machines: exit %d: %s", ran.Exit, strings.TrimSpace(ran.Errors))
	}
	var listed struct {
		Macs []struct {
			ThisMac bool `json:"this_mac"`
			VMs     []struct {
				Name  string `json:"name"`
				State string `json:"state"`
			} `json:"vms"`
		} `json:"macs"`
	}
	if err := json.Unmarshal([]byte(ran.Output), &listed); err != nil {
		return nil, nil, fmt.Errorf("station machines: %w", err)
	}
	var fleet []domain.Machine
	var names []string
	for _, mac := range listed.Macs {
		if !mac.ThisMac {
			continue
		}
		for _, vm := range mac.VMs {
			names = append(names, vm.Name)
			machine := domain.Machine{Name: vm.Name, State: domain.Stopped}
			if _, err := domain.Named(vm.Name); err != nil {
				machine.Refused = Unnamed
			}
			if vm.State == string(domain.Running) {
				machine.State = domain.Running
			}
			fleet = append(fleet, machine)
		}
	}
	slices.SortFunc(fleet, func(a, b domain.Machine) int { return cmp.Compare(a.Name, b.Name) })
	return fleet, names, nil
}

func (h *Host) Start(_ context.Context, name string) error {
	return contract.Released.Of(name)
}

func (h *Host) Stop(_ context.Context, name string) error {
	return contract.Released.Of(name)
}

func (h *Host) Delete(_ context.Context, name string) error {
	return contract.Released.Of(name)
}

// invariant: no machine is made here: the machines of this host are the released Spwn's.
func (h *Host) Create(_ context.Context, order domain.Order) error {
	return contract.Released.Of(order.Name)
}

func (h *Host) Resize(_ context.Context, name string, _ domain.Size) error {
	return contract.Released.Of(name)
}

// invariant: a machine the released Spwn runs is never renamed here, and nothing is run to refuse it.
func (h *Host) Rename(_ context.Context, from, _ string) error {
	return contract.Released.Of(from)
}

// invariant: the console of a machine the released Spwn runs is the released Spwn's to read.
func (h *Host) Console(_ context.Context, name string, _ int) ([]string, error) {
	return nil, contract.Released.Of(name)
}

// invariant: the fleet is listed again no faster than every thirty seconds, whatever the host is told, and a change
// is said only when the fleet differs.
func (h *Host) Watch(ctx context.Context, changed func()) error {
	every := max(h.Every, fastest)
	after := h.After
	if after == nil {
		after = time.After
	}
	last, err := h.Machines(ctx)
	for err == nil {
		select {
		case <-ctx.Done():
			return nil
		case <-after(every):
		}
		var fleet []domain.Machine
		if fleet, err = h.Machines(ctx); err == nil && !slices.Equal(fleet, last) {
			last = fleet
			changed()
		}
	}
	if ctx.Err() != nil {
		return nil
	}
	return err
}

// invariant: a command is run in a machine by one fixed line, the machine's name and then the command after `--`,
// each of its words quoted whole for the shell of the machine, which reads the line `ssh` joins, so a word is never
// split or read as a command; and at most one login per machine runs at a time. A login that fails is `ssh`'s own 255: the command never ran,
// and the machine is not read, for the reason `ssh` gave. What the command printed is its output then its errors, as
// the system port hands them to an extension.
func (h *Host) Run(ctx context.Context, name string, command []string) (string, int, error) {
	one := h.one(name)
	one.Lock()
	defer one.Unlock()
	words := make([]string, len(command))
	for i, word := range command {
		words[i] = "'" + strings.ReplaceAll(word, "'", `'\''`) + "'"
	}
	args := append(slices.Clone(login), name, "--", strings.Join(words, " "))
	program, err := h.ssh(ctx)
	if err != nil {
		return "", 0, err
	}
	ctx, cancel := context.WithTimeout(ctx, logging)
	defer cancel()
	ran, err := h.Runner.Run(ctx, system.Command{Program: program, Args: args, Env: h.env()})
	switch {
	case err != nil:
		return "", 0, err
	case ran.Exit == 255:
		return "", 0, NotRead{Machine: name, Reason: reason(ran.Errors)}
	}
	return ran.Output + ran.Errors, ran.Exit, nil
}

func (h *Host) one(name string) *sync.Mutex {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.running == nil {
		h.running = map[string]*sync.Mutex{}
	}
	if h.running[name] == nil {
		h.running[name] = &sync.Mutex{}
	}
	return h.running[name]
}

// value: a machine whose login failed, and why, in the words a row says beside "Not read".
type NotRead struct {
	Machine, Reason string
}

func (n NotRead) Error() string { return "not read: " + n.Reason }

// value: what `ssh` says when it gives up, read as a reason; the first match wins, and what no line names is said as
// `ssh` said it.
var reasons = []struct{ says, reason string }{
	{"REMOTE HOST IDENTIFICATION HAS CHANGED", "its host key changed since it was pinned, and it is not trusted"},
	{"Host key verification failed", "its host key is not the one pinned, and it is not trusted"},
	{"agent", "the released Spwn's key agent does not answer"},
	{"Permission denied", "it refused every key, and nothing is asked in their place"},
	{"Connection timed out", "it did not answer in five seconds"},
	{"Connection refused", "it refused the connection"},
}

func reason(said string) string {
	for _, known := range reasons {
		if strings.Contains(said, known.says) {
			return known.reason
		}
	}
	if line, _, _ := strings.Cut(strings.TrimSpace(said), "\n"); line != "" {
		return line
	}
	return "the login failed, and said nothing"
}
