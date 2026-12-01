package replaced

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"sync"
	"time"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
)

// value: one machine as the released Spwn lists it, on this Mac or on another one.
type Listed struct {
	Name, State string
	Elsewhere   bool
}

// value: this Mac as the released Spwn leaves it, seen through the two programs the host `replaced` runs: its
// command line, which lists the machines, and `ssh`, which logs into one by the block it keeps. Each login takes a
// moment, so two at once on one machine would be seen.
type Released struct {
	mu sync.Mutex
	// value: the machines its command line lists.
	Listed []Listed
	// value: whether its key agent answers; it does not while the released Spwn is stopped.
	Agent bool
	// value: the machines whose host key is not the one pinned, and the ones no key is pinned for.
	Changed, Unpinned map[string]bool
	// value: the machines that would ask for a password when nothing forbids asking.
	Asking map[string]bool
	// value: the pin file `ssh` keeps, which a login that trusts a new key adds a line to.
	Pins []byte
	// value: how many times a login asked something of a person, and the most logins that ran at once on one
	// machine.
	Asked, MostAtOnce int
	now               map[string]int
}

// value: the computer of the host: the command line at its place in the owner's home, and `ssh` at the system's own
// place.
func (r *Released) Runner() *systemfake.Runner {
	return &systemfake.Runner{Programs: map[string]systemfake.Program{
		Station: {Answers: r.list},
		SSH:     {Answers: r.login},
	}}
}

// value: the place of the system's own `ssh`, the one a login is ever run by.
const SSH = "/usr/bin/ssh"

// value: the system's `ssh` as the door reads it: root's alone, as its folder is.
var Login = system.Installed{
	Path: SSH, Owner: system.Root, Permissions: 0o755, Head: []byte{0xcf, 0xfa, 0xed, 0xfe},
	File: system.Identity{Device: 1, Inode: 11}, Folder: system.Identity{Device: 1, Inode: 10}, FolderOwner: system.Root, FolderPermissions: 0o755,
}

// value: the owner's home the engine opened, and the released command line in it, where the released Spwn installs
// it: a program only the owner can change, in a folder only the owner can change.
const (
	Owned   = "/proof/owner"
	Station = Owned + "/.local/bin/station"
)

// value: the door that reads the two programs before they run: the released command line as it stands in the home,
// and the system's `ssh`.
func (r *Released) Installs() systemfake.Installs {
	return systemfake.Installs{Station: Installed, SSH: Login}
}

// value: the command line as the door reads it at its place: the owner's alone, as its folder is.
var Installed = system.Installed{
	Path: Station, Owner: system.Self, Permissions: 0o755, Head: []byte{0xcf, 0xfa, 0xed, 0xfe},
	File: system.Identity{Device: 1, Inode: 7}, Folder: system.Identity{Device: 1, Inode: 3}, FolderOwner: system.Self, FolderPermissions: 0o755,
}

// value: the home the engine opened, as the host asks it.
func Home(context.Context) (string, error) { return Owned, nil }

// value: the environment the host is handed: the path launchd gives an app opened from the Finder, which holds no
// folder of the owner's home, so the command line is never found by its name.
var Owner = []string{"HOME=" + Owned, "PATH=/usr/bin:/bin:/usr/sbin:/sbin"}

// value: the same environment, read by name, as the engine hands it.
func Variable(name string) (string, bool) {
	for _, pair := range Owner {
		if key, value, _ := strings.Cut(pair, "="); key == name {
			return value, true
		}
	}
	return "", false
}

// value: the words of a line as a shell reads it, for the quoting the host writes: words split on spaces, a quoted
// part kept whole, a backslash keeping the character after it; false for a quote left open.
func words(line string) ([]string, bool) {
	var read []string
	var word strings.Builder
	quoted, started := false, false
	for i := 0; i < len(line); i++ {
		switch c := line[i]; {
		case quoted && c == '\'':
			quoted = false
		case quoted:
			word.WriteByte(c)
		case c == '\'':
			quoted, started = true, true
		case c == '\\' && i+1 < len(line):
			i++
			word.WriteByte(line[i])
			started = true
		case c == ' ':
			if started {
				read = append(read, word.String())
				word.Reset()
				started = false
			}
		default:
			word.WriteByte(c)
			started = true
		}
	}
	if quoted {
		return nil, false
	}
	if started {
		read = append(read, word.String())
	}
	return read, true
}

func (r *Released) list(command system.Command) system.Ran {
	if !slices.Equal(command.Args, []string{"machines", "--this-mac", "--json"}) {
		return system.Ran{Errors: "unknown line\n", Exit: 2}
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	type vm struct {
		Name  string `json:"name"`
		State string `json:"state"`
	}
	type mac struct {
		Name    string `json:"name"`
		ThisMac bool   `json:"this_mac"`
		VMs     []vm   `json:"vms"`
	}
	here, there := mac{Name: "this", ThisMac: true, VMs: []vm{}}, mac{Name: "other", VMs: []vm{}}
	for _, listed := range r.Listed {
		if listed.Elsewhere {
			there.VMs = append(there.VMs, vm{listed.Name, listed.State})
		} else {
			here.VMs = append(here.VMs, vm{listed.Name, listed.State})
		}
	}
	document, _ := json.Marshal(map[string]any{"macs": []mac{here, there}})
	return system.Ran{Output: string(document) + "\n"}
}

// value: the fixed options before the name; a line that differs is refused as a line it never runs.
var fixed = []string{"-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ControlMaster=no", "-o", "ConnectTimeout=5"}

func (r *Released) login(command system.Command) system.Ran {
	args := command.Args
	if len(args) < len(fixed)+2 || args[len(fixed)+1] != "--" {
		return system.Ran{Errors: "usage: ssh\n", Exit: 255}
	}
	options, name, run := args[:len(fixed)], args[len(fixed)], args[len(fixed)+2:]
	strict, batch := slices.Contains(options, "StrictHostKeyChecking=yes"), slices.Contains(options, "BatchMode=yes")
	r.mu.Lock()
	if r.now == nil {
		r.now = map[string]int{}
	}
	r.now[name]++
	r.MostAtOnce = max(r.MostAtOnce, r.now[name])
	r.mu.Unlock()
	time.Sleep(10 * time.Millisecond)
	r.mu.Lock()
	defer r.mu.Unlock()
	r.now[name]--
	switch {
	case r.Changed[name]:
		return system.Ran{Errors: "@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nHost key verification failed.\n", Exit: 255}
	case r.Unpinned[name] && strict:
		return system.Ran{Errors: "No ED25519 host key is known for " + name + " and you have requested strict checking.\nHost key verification failed.\n", Exit: 255}
	case r.Unpinned[name]:
		r.Pins = append(r.Pins, []byte(name+" ssh-ed25519 AAAA\n")...)
	}
	if !r.Agent {
		return system.Ran{Errors: "Error connecting to agent: No such file or directory\n" + name + ": Permission denied (publickey).\n", Exit: 255}
	}
	if r.Asking[name] {
		if !batch {
			r.Asked++
		}
		return system.Ran{Errors: name + ": Permission denied (publickey,password).\n", Exit: 255}
	}
	state := ""
	for _, listed := range r.Listed {
		if listed.Name == name && !listed.Elsewhere {
			state = listed.State
		}
	}
	switch {
	case state == "":
		return system.Ran{Errors: "ssh: Could not resolve hostname " + name + "\n", Exit: 255}
	case state != "running":
		return system.Ran{Errors: "ssh: connect to host " + name + " port 22: Connection refused\n", Exit: 255}
	}
	run, read := words(strings.Join(run, " "))
	if !read {
		return system.Ran{Errors: "sh: unterminated quoted string\n", Exit: 2}
	}
	switch strings.Join(run, "\x00") {
	case "sh\x00-c\x00echo up; exit 3":
		return system.Ran{Output: "up\n", Exit: 3}
	case "uname":
		return system.Ran{Output: "Linux\n"}
	}
	return system.Ran{Errors: "sh: " + strings.Join(run, " ") + ": not found\n", Exit: 127}
}
