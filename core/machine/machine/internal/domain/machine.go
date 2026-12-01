package domain

import (
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/contract"
)

type State string

const (
	Stopped State = "stopped"
	Running State = "running"
)

type Machine struct {
	Name  string
	State State
	// value: the system a virtual machine runs, `macos` or `linux`; empty for a machine whose system is not known here.
	System string
	// value: the size of its disk in gigabytes, zero when the host said none.
	Disk int
	// value: a throwaway, which `machines cleanup` deletes once it is stopped; any other machine is kept.
	Ephemeral bool
	// value: why no act of this engine reaches the machine, which is shown and never acted on; empty for every other.
	Refused string
}

// value: what a machine is given to run: processors, memory in megabytes, disk in gigabytes; zero leaves each as the
// image or the machine has it.
type Size struct {
	CPUs   int
	Memory int
	Disk   int
}

// value: a machine to make: its name, the image it is made from, the size it is given, whether it is a throwaway, and
// the folders of the owner's home it shares, each by its path from the home.
type Order struct {
	Name      string
	Image     string
	Size      Size
	Ephemeral bool
	Mounts    []string
}

// value: the folders of a home no machine shares, each with all it holds: keys, the Mac's own data, and the roots the
// system gives a program, which hold this program's tree, whose data holds the disks of the machines, and the
// released Spwn's. A folder that holds one of them is refused too, so the home is never shared whole.
var Unshared = []string{".ssh", ".gnupg", "Library", ".config", ".local"}

// invariant: a file of the home a copy reads or writes is named by a clean path below it, never the home whole, and
// its first folder is neither hidden, its name starting with a dot, nor Library, compared caseless as a Mac reads
// them: keys, the Mac's own data and the files of each Spwn, the released one's included, all live there.
func Copied(below string) bool {
	if below == "" || path.Clean(below) != below || path.IsAbs(below) || below == "." || strings.HasPrefix(below, "../") || below == ".." {
		return false
	}
	first, _, _ := strings.Cut(below, "/")
	return !strings.HasPrefix(first, ".") && !strings.EqualFold(first, "Library")
}

var mountWord = regexp.MustCompile(`^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$`)

// invariant: the folders a machine shares are written apart by commas, each a clean path from the home in letters,
// digits, `.`, `_` and `-` alone, never `.`, `..`, absolute or climbing, never one of unshared nor inside nor above
// one, compared caseless as a Mac reads them; no two share a folder or the last name the guest mounts it by. Empty
// shares nothing.
func Mounts(raw string, unshared []string) ([]string, error) {
	if raw == "" {
		return nil, nil
	}
	var folders []string
	tags := map[string]bool{}
	for _, folder := range strings.Split(raw, ",") {
		if !mountWord.MatchString(folder) || path.Clean(folder) != folder || slices.ContainsFunc(strings.Split(folder, "/"), func(word string) bool { return word == "." || word == ".." }) {
			return nil, contract.BadMount.Of(folder)
		}
		at := strings.ToLower(folder)
		for _, kept := range unshared {
			kept = strings.ToLower(kept)
			if at == kept || strings.HasPrefix(at, kept+"/") || strings.HasPrefix(kept, at+"/") {
				return nil, contract.BadMount.Of(folder)
			}
		}
		tag := strings.ToLower(path.Base(folder))
		if tags[tag] {
			return nil, contract.BadMount.Of(folder)
		}
		tags[tag] = true
		folders = append(folders, folder)
	}
	return folders, nil
}

// value: the smallest disk a machine running macOS is given, in gigabytes, whatever its image says.
const MacDisk = 256

var sized = regexp.MustCompile(`^([1-9][0-9]{0,5})([MGT])$`)

// invariant: a size is a whole number then `M`, `G` or `T`, read in megabytes; empty is no size, zero.
func Megabytes(raw string) (int, error) {
	if raw == "" {
		return 0, nil
	}
	read := sized.FindStringSubmatch(raw)
	if read == nil {
		return 0, contract.BadSize.Of(raw)
	}
	n, _ := strconv.Atoi(read[1])
	return n * map[string]int{"M": 1, "G": 1024, "T": 1024 * 1024}[read[2]], nil
}

// invariant: a disk is a whole number of gigabytes, so a size of a disk under one gigabyte, or not a whole one, is
// refused.
func Gigabytes(raw string) (int, error) {
	megabytes, err := Megabytes(raw)
	if err != nil || megabytes%1024 != 0 {
		return 0, contract.BadSize.Of(raw)
	}
	return megabytes / 1024, nil
}

// invariant: a disk only grows: a disk asked under the one a machine or its image has is refused, and so is a disk
// of a machine running macOS under MacDisk. The disk asked is the one to give; zero keeps the one there.
func Disk(name, system string, has, asked int) (int, error) {
	floor := has
	if system == MacOS {
		floor = max(floor, MacDisk)
	}
	switch {
	case asked == 0 && has >= floor:
		return 0, nil
	case asked == 0:
		return floor, nil
	case asked < floor:
		return 0, contract.SmallDisk.Of(name + ": " + strconv.Itoa(asked) + "G asked, " + strconv.Itoa(floor) + "G at least")
	}
	return asked, nil
}

// value: the lines of a console read when none are asked, and the most that may be asked.
const (
	ConsoleLines = 200
	MostLines    = 10000
)

// invariant: the lines asked of a console are a whole number from 0, every line, to MostLines; empty is
// ConsoleLines.
func Lines(raw string) (int, error) {
	if raw == "" {
		return ConsoleLines, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 || n > MostLines || strconv.Itoa(n) != raw {
		return 0, contract.BadLines.Of(raw)
	}
	return n, nil
}

// value: what is left of a cleanup: the throwaways it deletes, and the ones it leaves because they run.
type Cleanup struct {
	Deleted []string
	Running []string
}

// invariant: a cleanup touches throwaways alone: every one that is stopped is deleted and every one that runs is left
// and named; a name given that is not a throwaway is refused, and so the whole cleanup, before anything is deleted.
func Clean(fleet []Machine, named []string) (Cleanup, error) {
	cleanup := Cleanup{Deleted: []string{}, Running: []string{}}
	chosen := fleet
	if len(named) > 0 {
		chosen = nil
		for _, raw := range named {
			name, err := Named(raw)
			if err != nil {
				return Cleanup{}, err
			}
			machine, err := Find(fleet, name)
			if err != nil {
				return Cleanup{}, err
			}
			if !machine.Ephemeral {
				return Cleanup{}, contract.Kept.Of(name)
			}
			chosen = append(chosen, machine)
		}
	}
	for _, machine := range chosen {
		switch {
		case !machine.Ephemeral:
		case machine.State == Running:
			cleanup.Running = append(cleanup.Running, machine.Name)
		default:
			cleanup.Deleted = append(cleanup.Deleted, machine.Name)
		}
	}
	return cleanup, nil
}

// value: how a machine's run ends when it is stopped: by its own shutdown, waited for, or by the hypervisor's hard
// stop at once.
type Ending int

const (
	OwnShutdown Ending = iota
	HardStop
)

// value: the program and words that power a guest off from inside, run as root through the port of root, and answer
// before the guest goes: macOS's own shutdown, systemd's poweroff not waited for.
func PowerOff(system string) (program string, words []string) {
	if system == MacOS {
		return "/sbin/shutdown", []string{"-h", "now"}
	}
	return "systemctl", []string{"--no-block", "poweroff"}
}

// value: the line that ends with status zero when a guest is already going down: systemd stopping, or logind holding
// a poweroff; macOS refuses its line only for its sudo rule, so it has none.
func GoingDown(system string) []string {
	if system == MacOS {
		return nil
	}
	return []string{"sh", "-c", `[ "$(systemctl is-system-running)" = stopping ] || busctl get-property org.freedesktop.login1 /org/freedesktop/login1 org.freedesktop.login1.Manager PreparingForShutdown | grep -qx "b true"`}
}

// value: what a guest answered a line, through its dial: Dropped when the dial ended before the line's status came
// back.
type Answer struct {
	Exit    int
	Dropped bool
}

// invariant: a guest is left to its own shutdown when it took its poweroff, or refused it while it is already going
// down, which a dial dropped on the question of going down says too; a poweroff that never answered, or one refused
// by a guest that is not going down, goes to the hard stop at once.
func Ends(poweroff Answer, down *Answer) Ending {
	switch {
	case poweroff.Dropped:
		return HardStop
	case poweroff.Exit == 0:
		return OwnShutdown
	case down == nil:
		return HardStop
	case down.Dropped || down.Exit == 0:
		return OwnShutdown
	}
	return HardStop
}

// value: how many virtual machines running macOS a Mac runs at once: the most macOS lets one Mac run.
const MostMacs = 2

const MacOS = "macos"

var name = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: a name is a machine's, lowercase letters, digits and dashes, or the name of the computer itself, which
// no machine can take.
func Named(raw string) (string, error) {
	if raw != extension.ThisMac && !name.MatchString(raw) {
		return "", contract.BadName.Of(raw)
	}
	return raw, nil
}

func Find(fleet []Machine, name string) (Machine, error) {
	for _, machine := range fleet {
		if machine.Name == name {
			return machine, nil
		}
	}
	return Machine{}, contract.NoMachine.Of(name)
}

// invariant: a running machine cannot be started.
func Start(machine Machine) (Machine, error) {
	if machine.State == Running {
		return machine, contract.AlreadyRunning.Of(machine.Name)
	}
	machine.State = Running
	return machine, nil
}

// invariant: a machine running macOS is not started while two others run on this Mac, since macOS runs two at most;
// the refusal names the two that run.
func Room(fleet []Machine, machine Machine) error {
	if machine.System != MacOS {
		return nil
	}
	var running []string
	for _, other := range fleet {
		if other.Name != machine.Name && other.System == MacOS && other.State == Running {
			running = append(running, other.Name)
		}
	}
	if len(running) >= MostMacs {
		return contract.TwoMacs.Of(machine.Name + ": " + strings.Join(running, " and ") + " run")
	}
	return nil
}

// invariant: a running machine is not deleted: what it holds in memory would be lost with its disk, so it is stopped
// first, by its owner.
func Deletable(machine Machine) error {
	if machine.State == Running {
		return contract.Running.Of(machine.Name)
	}
	return nil
}

// invariant: only a running machine runs a command.
func Runs(machine Machine) error {
	if machine.State != Running {
		return contract.NotRunning.Of(machine.Name)
	}
	return nil
}
