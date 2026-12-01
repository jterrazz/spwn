package tart

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/domain"
)

// value: the guests of the engine, as the `tart` program runs them through the door of this computer.
type Tart struct {
	runner system.Runner
	folder string
	binary string
	// value: the door the engine's own `tart` was read through, and the file as it was read, which each run is held
	// to; none when a proof names the program itself.
	installs  system.Installs
	installed system.Installed
	// value: the engine's own folder of data, through the door of files, where a guest's configuration is read; none
	// when a proof names no folder.
	files system.Files
	// value: how often a boot looks whether its guest runs yet; zero is a tenth of a second.
	Poll time.Duration
	// value: what `tart run` said of the last run of each guest that ended, held in the engine's memory alone.
	mu   sync.Mutex
	said map[string]string
	// value: one lock per name a make holds from its first list to its last cleanup.
	making map[string]chan struct{}
}

// value: how long a run's answer may grow while its guest lives, and how many looks a boot takes before it is late.
const (
	runBound    = 64 << 20
	configBound = 64 << 10
	looks       = 300
	stopWait    = "30"
)

// value: the guests kept in the folder of machines of the engine's folder of data, run by the `tart` at binary, an
// absolute path a proof names.
func New(runner system.Runner, data, binary string) (*Tart, error) {
	folder, err := home(data)
	if err != nil {
		return nil, err
	}
	if !filepath.IsAbs(binary) {
		return nil, contract.TartUntrusted.Of(binary + ": not an absolute path")
	}
	return &Tart{runner: runner, folder: folder, binary: binary}, nil
}

// value: the guests kept in the folder of machines of the engine's folder of data, run by the engine's own `tart`,
// read through installs at its place in that folder, and read again before each run.
func Own(ctx context.Context, runner system.Runner, installs system.Installs, files system.Files, data string) (*Tart, error) {
	if _, err := home(data); err != nil {
		return nil, err
	}
	place := Place(data)
	installed, err := Find(ctx, installs, runtime.GOOS, place)
	if err != nil {
		return nil, err
	}
	if err := Sealed(ctx, files); err != nil {
		return nil, err
	}
	technology, err := New(runner, data, place)
	if err != nil {
		return nil, err
	}
	technology.installs, technology.installed, technology.files = installs, installed, files
	return technology, nil
}

// value: the same guests, their configuration read through files, the engine's own folder of data.
func (t *Tart) Reads(files system.Files) *Tart {
	t.files = files
	return t
}

func (t *Tart) command(args ...string) system.Command {
	return system.Command{Program: t.binary, Args: args, Env: environment(t.folder)}
}

// invariant: a run of `tart` is made only once its file was read again, is still the one the engine read, and still has
// the bytes summed at install.
func (t *Tart) run(ctx context.Context, command system.Command) (system.Ran, error) {
	if t.installs != nil {
		if err := held(ctx, t.installs, t.binary, t.installed); err != nil {
			return system.Ran{}, err
		}
		if err := Sealed(ctx, t.files); err != nil {
			return system.Ran{}, err
		}
	}
	return t.runner.Run(ctx, command)
}

// invariant: a guest is a local machine of the folder; an image `tart` cached from a registry is no guest.
func (t *Tart) Guests(ctx context.Context) ([]contract.Guest, error) {
	ran, err := t.ask(ctx, "", "list", "--format", "json")
	if err != nil {
		return nil, err
	}
	var listed []struct {
		Name    string
		Source  string
		Running bool
		Disk    int
	}
	if err := json.Unmarshal([]byte(ran.Output), &listed); err != nil {
		return nil, fmt.Errorf("tart list: %w", err)
	}
	guests := []contract.Guest{}
	for _, one := range listed {
		if one.Source == "local" {
			guests = append(guests, contract.Guest{Name: one.Name, Running: one.Running, Disk: one.Disk})
		}
	}
	slices.SortFunc(guests, func(a, b contract.Guest) int { return cmp.Compare(a.Name, b.Name) })
	return guests, nil
}

func (t *Tart) Boot(ctx context.Context, name string, shares []contract.Share) error {
	args, err := t.ran(ctx, name, shares)
	if err != nil {
		return err
	}
	return t.start(ctx, name, t.command(append(args, name)...))
}

// invariant: a bridged run is never started without the proof of this guest's lockdown: no proof, or another guest's,
// is refused before `tart` is run.
func (t *Tart) Bridge(ctx context.Context, name, onto string, proof domain.Proof, shares []contract.Share) error {
	if !proof.Names(name) {
		return contract.Unlocked.Of(name + ": no proof of its lockdown")
	}
	args, err := t.ran(ctx, name, shares)
	if err != nil {
		return err
	}
	return t.start(ctx, name, t.command(append(args, "--net-bridged", onto, name)...))
}

// value: the folder of the consoles of the guests, in the engine's own folder of data, beside the folder of guests.
const consoles = "consoles"

// invariant: a run writes its guest's serial console to a file of its own in the engine's folder of data, emptied
// before the run so the console is one run's, and made there first, since `tart` refuses a console that is not there;
// each share is one `--dir`, its folder, then `ro` when the guest may only read it, then its tag. With no folder of
// data, a proof that names none, the run writes no console.
func (t *Tart) ran(ctx context.Context, name string, shares []contract.Share) ([]string, error) {
	args := []string{"run", "--no-graphics"}
	if t.files != nil {
		console := filepath.Join(consoles, name)
		if err := t.files.Make(ctx, consoles); err != nil {
			return nil, err
		}
		seen := system.Seen{}
		read, err := t.files.Read(ctx, console, runBound)
		var refused *failure.Error
		switch {
		case err == nil:
			seen = read.Seen
		case !errors.As(err, &refused) || refused.Mode.Code != system.NoFile.Code:
			return nil, err
		}
		if err := t.files.Write(ctx, console, nil, 0o600, seen); err != nil {
			return nil, err
		}
		args = append(args, "--serial-path", filepath.Join(filepath.Dir(t.folder), console))
	}
	for _, share := range shares {
		options := "tag=" + share.Tag
		if share.ReadOnly {
			options = "ro," + options
		}
		args = append(args, "--dir="+share.Folder+":"+options)
	}
	t.remember(name, "")
	return args, nil
}

// value: what the last run of a guest said as it ended, kept until its next run; empty forgets it.
func (t *Tart) remember(name, said string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.said == nil {
		t.said = map[string]string{}
	}
	if said == "" {
		delete(t.said, name)
		return
	}
	t.said[name] = said
}

func (t *Tart) told(name string) string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.said[name]
}

// invariant: `tart run` lives as long as its guest, so it is left running on a context no caller ends, and a boot
// returns once the guest is listed running, or with what the run said when it ended first; what the run said is kept
// as the hypervisor's own lines of the guest's console.
func (t *Tart) start(ctx context.Context, name string, run system.Command) error {
	run.Most = runBound
	ended := make(chan error, 1)
	go func() {
		ran, err := t.run(context.WithoutCancel(ctx), run)
		t.remember(name, ran.Output+ran.Errors)
		switch {
		case err != nil:
			ended <- err
		case ran.Exit != 0:
			ended <- refusal(name, run.Args[0], ran)
		default:
			ended <- errors.New("tart run: the run ended as it began")
		}
	}()
	poll := cmp.Or(t.Poll, 100*time.Millisecond)
	for range looks {
		select {
		case err := <-ended:
			return err
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(poll):
		}
		guests, err := t.Guests(ctx)
		if err != nil {
			return err
		}
		if slices.ContainsFunc(guests, func(g contract.Guest) bool { return g.Name == name && g.Running }) {
			return nil
		}
	}
	return errors.New("tart run: the guest is still not running")
}

func (t *Tart) Address(ctx context.Context, name string, network contract.Network, wait time.Duration) (string, error) {
	args := []string{"ip", name, "--wait", strconv.Itoa(int(wait.Seconds()))}
	if network == contract.Bridged {
		args = append(args, "--resolver", "arp")
	}
	ran, err := t.run(ctx, t.command(args...))
	switch {
	case err != nil:
		return "", err
	case ran.Exit == 0:
		return strings.TrimSpace(ran.Output), nil
	case strings.HasPrefix(ran.Errors, "no IP address found"):
		return "", nil
	}
	return "", refusal(name, "ip", ran)
}

func (t *Tart) Stop(ctx context.Context, name string) error {
	_, err := t.ask(ctx, name, "stop", "--timeout", stopWait, name)
	return err
}

// invariant: a guest is made by `tart clone` from a guest of the same folder, never from a registry, and its system is
// read from the configuration `tart` wrote for it in the engine's own folder of guests; a clone whose system cannot be
// read is a failure, never a guess, and is deleted.
func (t *Tart) Create(ctx context.Context, name, from string) (contract.Made, error) {
	return t.clone(ctx, from, name, from)
}

// invariant: `tart clone` runs only onto a name no guest holds, a name taken refused before it runs; a clone that
// fails, by its exit or by its run, leaves no guest of its making: one the clone put in place before it failed is
// deleted, while a guest there before the clone is never touched.
func (t *Tart) clone(ctx context.Context, source, name, subject string) (contract.Made, error) {
	one := t.one(name)
	one <- struct{}{}
	defer func() { <-one }()
	before, err := t.Guests(ctx)
	if err != nil {
		return contract.Made{}, err
	}
	if slices.ContainsFunc(before, func(g contract.Guest) bool { return g.Name == name }) {
		return contract.Made{}, contract.Taken.Of(name)
	}
	ran, err := t.run(ctx, t.command("clone", source, name))
	switch {
	case err == nil && ran.Exit != 0 && strings.Contains(ran.Errors, fmt.Sprintf("VM %q already exists", name)):
		return contract.Made{}, contract.Taken.Of(name)
	case err == nil && ran.Exit != 0:
		err = refusal(subject, "clone", ran)
	}
	if err != nil {
		return contract.Made{}, errors.Join(err, t.leftover(context.WithoutCancel(ctx), name))
	}
	return t.cloned(ctx, name)
}

// invariant: two makes of one name run one after the other, each from its first list to its last cleanup, so the
// second finds the first's guest and is refused as the name taken, and never deletes it. Nothing above serializes
// them: the fleet's record refuses a second make of a machine, but an image's fetch amends its own record whatever is
// there, and a machine and an image are kept in two stores; one engine runs per account, so a lock of this process
// is enough. The lock is a channel of one place, held by the make that put a word in it.
func (t *Tart) one(name string) chan struct{} {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.making == nil {
		t.making = map[string]chan struct{}{}
	}
	if t.making[name] == nil {
		t.making[name] = make(chan struct{}, 1)
	}
	return t.making[name]
}

// value: the guest a failed clone left under the name, deleted; nothing when none stands there.
func (t *Tart) leftover(ctx context.Context, name string) error {
	after, err := t.Guests(ctx)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(after, func(g contract.Guest) bool { return g.Name == name }) {
		return nil
	}
	return t.Delete(ctx, name)
}

// invariant: a guest `tart clone` made is given a hardware address of its own, drawn at random by one `tart set`,
// before anything can boot it. `tart clone` draws one only when a guest of the folder it is told holds the address it
// copies, so a guest fetched from a registry keeps the address the registry wrote, which a twin the released Spwn
// fetched from that same image holds in its own folder; two guests of one address would share a lease, and `tart ip`
// could answer the other's. A guest whose address could not be drawn, or whose system could not be read, is deleted,
// and its make fails: a make that fails leaves no guest.
func (t *Tart) cloned(ctx context.Context, name string) (contract.Made, error) {
	var made contract.Made
	_, err := t.ask(ctx, name, "set", name, "--random-mac")
	if err == nil {
		made, err = t.system(ctx, name)
	}
	if err != nil {
		return contract.Made{}, errors.Join(err, t.Delete(context.WithoutCancel(ctx), name))
	}
	return made, nil
}

// invariant: an image of a registry is fetched by `tart clone` of its source, held to its digest, and only such a
// source: anything else is refused before `tart` runs. Its system is read as a clone's is.
func (t *Tart) Fetch(ctx context.Context, name, source string) (contract.Made, error) {
	if !domain.Pinned(source) {
		return contract.Made{}, contract.Unpinned.Of(source)
	}
	return t.clone(ctx, source, name, "")
}

// invariant: the console is the file the last run of the guest wrote, read through the door of the engine's folder
// of data, then what that run said; a guest that never ran here has neither.
func (t *Tart) Console(ctx context.Context, name string) (string, string, error) {
	said := t.told(name)
	if t.files == nil {
		return "", said, nil
	}
	read, err := t.files.Read(ctx, filepath.Join(consoles, name), runBound)
	var refused *failure.Error
	switch {
	case err == nil:
		return string(read.Bytes), said, nil
	case errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code):
		return "", said, nil
	}
	return "", "", err
}

// value: the folder `tart` keeps one folder per guest in, inside the folder of machines it is told: a guest's
// configuration is `vms/<name>/config.json` there.
const kept = "vms"

// value: the systems `tart` writes in a guest's configuration, by the word it writes.
var systems = map[string]contract.System{"darwin": contract.MacOS, "linux": contract.Linux}

func (t *Tart) system(ctx context.Context, name string) (contract.Made, error) {
	if t.files == nil {
		return contract.Made{}, fmt.Errorf("tart clone %s: no folder of data to read its system in", name)
	}
	read, err := t.files.Read(ctx, filepath.Join(configuration.Machines, kept, name, "config.json"), configBound)
	if err != nil {
		return contract.Made{}, fmt.Errorf("tart clone %s: %w", name, err)
	}
	var written struct {
		OS string `json:"os"`
	}
	if err := json.Unmarshal(read.Bytes, &written); err != nil {
		return contract.Made{}, fmt.Errorf("tart clone %s: %w", name, err)
	}
	system, known := systems[written.OS]
	if !known {
		return contract.Made{}, fmt.Errorf("tart clone %s: a system %q this build does not run", name, written.OS)
	}
	return contract.Made{System: system}, nil
}

// invariant: a guest is renamed by one `tart rename`, which refuses a guest that runs and a name a guest holds; its
// console goes with it in the engine's folder of data, written under its new name before it leaves the old, and what
// its last run said is kept under its new name.
func (t *Tart) Rename(ctx context.Context, from, to string) error {
	ran, err := t.run(ctx, t.command("rename", from, to))
	switch {
	case err != nil:
		return err
	case ran.Exit != 0 && strings.Contains(ran.Errors, "non-existent local VM"):
		return contract.Missing.Of(from)
	case ran.Exit != 0 && strings.Contains(ran.Errors, fmt.Sprintf("target VM %s already exists", to)):
		return contract.Taken.Of(to)
	case ran.Exit != 0 && strings.TrimSpace(ran.Errors) == fmt.Sprintf("VM %q is running", from):
		return contract.Running.Of(from)
	case ran.Exit != 0:
		return refusal(from, "rename", ran)
	}
	t.remember(to, t.told(from))
	t.remember(from, "")
	if t.files == nil {
		return nil
	}
	return t.carried(ctx, filepath.Join(consoles, from), filepath.Join(consoles, to))
}

// invariant: a console is carried whole: written at its new name over what was there, then removed from its old one
// only while it is still what was read; a guest that never ran has none to carry.
func (t *Tart) carried(ctx context.Context, from, to string) error {
	read, err := t.files.Read(ctx, from, runBound)
	var refused *failure.Error
	switch {
	case errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code):
		return nil
	case err != nil:
		return err
	}
	seen := system.Seen{}
	if there, err := t.files.Read(ctx, to, runBound); err == nil {
		seen = there.Seen
	}
	if err := t.files.Write(ctx, to, read.Bytes, 0o600, seen); err != nil {
		return err
	}
	return t.files.Remove(ctx, from, read.Seen)
}

// invariant: a resize is one `tart set`, naming only what it changes; nothing to change runs nothing.
func (t *Tart) Resize(ctx context.Context, name string, size contract.Size) error {
	args := []string{"set", name}
	for _, given := range []struct {
		flag  string
		value int
	}{{"--cpu", size.CPUs}, {"--memory", size.Memory}, {"--disk-size", size.Disk}} {
		if given.value > 0 {
			args = append(args, given.flag, strconv.Itoa(given.value))
		}
	}
	if len(args) == 2 {
		return nil
	}
	_, err := t.ask(ctx, name, args...)
	return err
}

// invariant: a guest deleted leaves nothing of its own in the engine's folder of data: its console goes with it, and
// what its last run said is forgotten.
func (t *Tart) Delete(ctx context.Context, name string) error {
	if _, err := t.ask(ctx, name, "delete", name); err != nil {
		return err
	}
	t.remember(name, "")
	if t.files == nil {
		return nil
	}
	console := filepath.Join(consoles, name)
	read, err := t.files.Read(ctx, console, runBound)
	if err != nil {
		return nil
	}
	return t.files.Remove(ctx, console, read.Seen)
}

// invariant: `tart exec` exits with the command's own status, so only `tart`'s own word that the guest is not there is
// a refusal; any other end is the command's answer.
func (t *Tart) Exec(ctx context.Context, name string, command []string) (contract.Ran, error) {
	ran, err := t.run(ctx, t.command(append([]string{"exec", name}, command...)...))
	switch {
	case err != nil:
		return contract.Ran{}, err
	case ran.Exit != 0 && strings.Contains(ran.Errors, fmt.Sprintf("VM %q does not exist", name)):
		return contract.Ran{}, contract.Missing.Of(name)
	case ran.Exit != 0 && strings.HasPrefix(ran.Errors, fmt.Sprintf("VM %q is not running", name)):
		return contract.Ran{}, contract.Halted.Of(name)
	}
	return contract.Ran{Output: ran.Output, Exit: ran.Exit}, nil
}

// invariant: the default interface is the one the Mac's table of routes says; a Mac with no default route has none.
func (t *Tart) Interface(ctx context.Context) (string, error) {
	ran, err := t.runner.Run(ctx, system.Command{Program: route, Args: []string{"-n", "get", "default"}, Env: environment(t.folder)})
	if err != nil || ran.Exit != 0 {
		return "", err
	}
	for line := range strings.Lines(ran.Output) {
		if onto, found := strings.CutPrefix(strings.TrimSpace(line), "interface: "); found {
			return strings.TrimSpace(onto), nil
		}
	}
	return "", nil
}

func (t *Tart) ask(ctx context.Context, name string, args ...string) (system.Ran, error) {
	ran, err := t.run(ctx, t.command(args...))
	if err != nil {
		return ran, err
	}
	if ran.Exit != 0 {
		return ran, refusal(name, args[0], ran)
	}
	return ran, nil
}

func refusal(name, verb string, ran system.Ran) error {
	said := strings.TrimSpace(ran.Errors)
	switch {
	case name != "" && strings.Contains(said, "does not exist"):
		return contract.Missing.Of(name)
	case name != "" && verb == "delete" && said == fmt.Sprintf("VM %q is running", name):
		return contract.Running.Of(name)
	}
	return fmt.Errorf("tart %s: %s", verb, said)
}
