package fake

import (
	"cmp"
	"context"
	"fmt"
	"maps"
	"slices"
	"sync"
	"time"

	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/domain"
)

// value: one guest of the fake: whether it runs, where, and what it leases there.
type guest struct {
	running bool
	onto    string
	system  contract.System
	size    contract.Size
}

// value: a technology held in memory, which says each thing it was asked, in order, as `boot dev`, `onto dev en0`,
// `address dev behind`, `stop dev`. A guest leases the address it was told on a network once it runs there, and a
// stop the fake was told to refuse leaves its guest running.
type Technology struct {
	mu      sync.Mutex
	guests  map[string]*guest
	leases  map[string]map[contract.Network]string
	onto    string
	refuses map[string]bool
	answers map[string]contract.Ran
	asked   []string
	// value: the images a registry holds, by source, and the consoles of the guests, as a proof lays them.
	registry map[string]contract.System
	consoles map[string][2]string
	// value: what a running guest answers each command run in it, when a proof says so; it may Halt the guest.
	Inside func(name string, command []string) (contract.Ran, error)
}

// value: the host key every guest of the fake prints, as a guest's sshd made it at its first boot, unless a proof
// tells `/bin/cat` to answer otherwise.
const HostKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z"

func New(guests ...contract.Guest) *Technology {
	t := &Technology{guests: map[string]*guest{}, leases: map[string]map[contract.Network]string{}, onto: "en0", refuses: map[string]bool{}, answers: map[string]contract.Ran{"/bin/cat": {Output: HostKey + " root@guest\n"}}}
	for _, g := range guests {
		t.guests[g.Name] = &guest{running: g.Running, system: contract.Linux, size: contract.Size{Disk: g.Disk}}
	}
	return t
}

// value: the size a guest was last given, and that every guest made from it starts with.
func (t *Technology) Size(name string) contract.Size {
	t.mu.Lock()
	defer t.mu.Unlock()
	if g := t.guests[name]; g != nil {
		return g.size
	}
	return contract.Size{}
}

func (t *Technology) Resize(_ context.Context, name string, size contract.Size) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note(fmt.Sprintf("resize %s %d %d %d", name, size.CPUs, size.Memory, size.Disk))
	g, there := t.guests[name]
	switch {
	case !there:
		return contract.Missing.Of(name)
	case g.running:
		return contract.Running.Of(name)
	}
	g.size.CPUs, g.size.Memory, g.size.Disk = cmp.Or(size.CPUs, g.size.CPUs), cmp.Or(size.Memory, g.size.Memory), cmp.Or(size.Disk, g.size.Disk)
	return nil
}

// value: a guest that runs macOS, and every guest made from it.
func (t *Technology) Mac(name string) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.guests[name].system = contract.MacOS
	return t
}

// value: the address the guest leases on that network whenever it runs there.
func (t *Technology) Leases(name string, network contract.Network, address string) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.leases[name] == nil {
		t.leases[name] = map[contract.Network]string{}
	}
	t.leases[name][network] = address
	return t
}

// value: the Mac's default interface; empty is a Mac with none.
func (t *Technology) Onto(onto string) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.onto = onto
	return t
}

// value: a guest whose every stop is asked and leaves it running.
func (t *Technology) Unstoppable(name string) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.refuses[name] = true
	return t
}

func (t *Technology) Asked() []string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return slices.Clone(t.asked)
}

func (t *Technology) note(said string) {
	t.asked = append(t.asked, said)
}

func (t *Technology) Guests(context.Context) ([]contract.Guest, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	guests := []contract.Guest{}
	for _, name := range slices.Sorted(maps.Keys(t.guests)) {
		guests = append(guests, contract.Guest{Name: name, Running: t.guests[name].running, Disk: t.guests[name].size.Disk})
	}
	slices.SortFunc(guests, func(a, b contract.Guest) int { return cmp.Compare(a.Name, b.Name) })
	return guests, nil
}

func (t *Technology) Boot(_ context.Context, name string, shares []contract.Share) error {
	return t.boot(name, "", "boot "+name+shared(shares))
}

func (t *Technology) Bridge(_ context.Context, name, onto string, proof domain.Proof, shares []contract.Share) error {
	if !proof.Names(name) {
		return contract.Unlocked.Of(name + ": no proof of its lockdown")
	}
	return t.boot(name, onto, "onto "+name+" "+onto+shared(shares))
}

// value: the shares of a boot as the fake says them: ` share <folder> <tag>`, then ` ro` when the guest only reads it.
func shared(shares []contract.Share) string {
	said := ""
	for _, share := range shares {
		said += " share " + share.Folder + " " + share.Tag
		if share.ReadOnly {
			said += " ro"
		}
	}
	return said
}

// value: an image a registry holds under that source, and the system its guests run.
func (t *Technology) Registry(source string, system contract.System) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.registry == nil {
		t.registry = map[string]contract.System{}
	}
	t.registry[source] = system
	return t
}

func (t *Technology) Fetch(_ context.Context, name, source string) (contract.Made, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	system, there := t.registry[source]
	switch {
	case !domain.Pinned(source):
		return contract.Made{}, contract.Unpinned.Of(source)
	case !there:
		return contract.Made{}, fmt.Errorf("tart clone: %s is not in the registry", source)
	case t.guests[name] != nil:
		return contract.Made{}, contract.Taken.Of(name)
	}
	t.note("fetch " + name + " " + source)
	t.guests[name] = &guest{system: system, size: contract.Size{Disk: 50}}
	return contract.Made{System: system}, nil
}

// value: what the guest wrote on its console in its last run, and what its hypervisor said of that run.
func (t *Technology) Wrote(name, console, said string) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.consoles == nil {
		t.consoles = map[string][2]string{}
	}
	t.consoles[name] = [2]string{console, said}
	return t
}

func (t *Technology) Console(_ context.Context, name string) (string, string, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	written := t.consoles[name]
	return written[0], written[1], nil
}

func (t *Technology) boot(name, onto, said string) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note(said)
	g, there := t.guests[name]
	switch {
	case !there:
		return contract.Missing.Of(name)
	case g.running:
		return contract.Unbooted.Of(name + ": it runs already")
	}
	g.running, g.onto = true, onto
	return nil
}

func (t *Technology) Address(_ context.Context, name string, network contract.Network, _ time.Duration) (string, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("address " + name + " " + map[contract.Network]string{contract.Behind: "behind", contract.Bridged: "bridged"}[network])
	g, there := t.guests[name]
	if !there {
		return "", contract.Missing.Of(name)
	}
	if !g.running || (g.onto != "") != (network == contract.Bridged) {
		return "", nil
	}
	return t.leases[name][network], nil
}

func (t *Technology) Stop(_ context.Context, name string) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("stop " + name)
	g, there := t.guests[name]
	switch {
	case !there:
		return contract.Missing.Of(name)
	case t.refuses[name]:
		return contract.Unstopped.Of(name)
	}
	g.running, g.onto = false, ""
	return nil
}

func (t *Technology) Create(_ context.Context, name, from string) (contract.Made, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("create " + name + " " + from)
	source, there := t.guests[from]
	switch {
	case !there:
		return contract.Made{}, contract.Missing.Of(from)
	case t.guests[name] != nil:
		return contract.Made{}, contract.Taken.Of(name)
	}
	t.guests[name] = &guest{system: source.system, size: source.size}
	return contract.Made{System: source.system}, nil
}

func (t *Technology) Rename(_ context.Context, from, to string) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("rename " + from + " " + to)
	g, there := t.guests[from]
	_, taken := t.guests[to]
	switch {
	case !there:
		return contract.Missing.Of(from)
	case g.running:
		return contract.Running.Of(from)
	case taken:
		return contract.Taken.Of(to)
	}
	t.guests[to], t.leases[to] = g, t.leases[from]
	delete(t.guests, from)
	delete(t.leases, from)
	if console, held := t.consoles[from]; held {
		t.consoles[to] = console
		delete(t.consoles, from)
	}
	return nil
}

func (t *Technology) Delete(_ context.Context, name string) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("delete " + name)
	g, there := t.guests[name]
	switch {
	case !there:
		return contract.Missing.Of(name)
	case g.running:
		return contract.Running.Of(name)
	}
	delete(t.guests, name)
	return nil
}

// value: a command run in a running guest answers what it was told, `Answers` of the command's first word, else
// nothing and a status of zero; in a stopped guest it is refused.
func (t *Technology) Exec(_ context.Context, name string, command []string) (contract.Ran, error) {
	ran, inside, err := t.exec(name, command)
	if err == nil && inside != nil {
		return inside(name, command)
	}
	return ran, err
}

func (t *Technology) exec(name string, command []string) (contract.Ran, func(string, []string) (contract.Ran, error), error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.note("exec " + name)
	g, there := t.guests[name]
	switch {
	case !there:
		return contract.Ran{}, nil, contract.Missing.Of(name)
	case !g.running:
		return contract.Ran{}, nil, contract.Halted.Of(name)
	case t.Inside != nil:
		return contract.Ran{}, t.Inside, nil
	case len(command) > 0:
		return t.answers[command[0]], nil, nil
	}
	return contract.Ran{}, nil, nil
}

// value: a guest that ends its own run, as its own shutdown does, unasked by the hypervisor.
func (t *Technology) Halt(name string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if g := t.guests[name]; g != nil {
		g.running, g.onto = false, ""
	}
}

// value: what a command of that first word answers in any running guest.
func (t *Technology) Answers(word string, ran contract.Ran) *Technology {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.answers[word] = ran
	return t
}

func (t *Technology) Interface(context.Context) (string, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.onto, nil
}

// value: where a guest runs now: empty when it is stopped, `behind` behind the Mac, else the interface it is bridged
// onto.
func (t *Technology) Where(name string) string {
	t.mu.Lock()
	defer t.mu.Unlock()
	g := t.guests[name]
	switch {
	case g == nil || !g.running:
		return ""
	case g.onto == "":
		return "behind"
	}
	return g.onto
}
