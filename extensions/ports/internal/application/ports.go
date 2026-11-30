package application

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/ports/contract"
	"spwn.sh/extensions/ports/internal/domain"
)

// value: the history Spwn keeps the ports of a machine in, its last word alone: the whole table, written at once.
const Kept = "ports"

// value: the exit of a shell asked for a program it does not have.
const noProgram = 127

var (
	status = []string{"tailscale", "status"}
	served = []string{"tailscale", "serve", "status", "--json"}
)

// value: how long a program the ports run on a machine may take to answer, a share served on a new certificate
// included.
const answering = 30 * time.Second

// value: the use cases of the ports of every machine, and how long each program they run may take. A change of a
// machine's table reads it, asks the private network and writes it back whole, one change at a time.
type Ports struct {
	Bound time.Duration
	mu    sync.Mutex
}

func New() *Ports {
	return &Ports{Bound: answering}
}

// invariant: the list says what Spwn shares and was told of, then every other port a program of the machine listens
// on, by who reaches it, the widest of its addresses; a port the machine alone reaches is listed only with `--all`. A
// machine whose listeners cannot be read lists nothing.
func (p *Ports) List(ctx context.Context, machine extension.Machine, in contract.ListInput) (contract.Ports, error) {
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	heard, err := p.listeners(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	known := map[int]bool{}
	for _, share := range table.Shares {
		known[share.Port] = true
	}
	for _, declared := range table.Declared {
		known[declared.Port] = true
	}
	listed := answer(machine.Name(), table)
	for _, listener := range heard {
		reach := listener.Reach()
		if known[listener.Port] || reach == domain.OnMachine && in.All != "true" {
			continue
		}
		listed.Listening = append(listed.Listening, contract.Listening{Port: listener.Port, Reach: reaches[reach], On: listener.On})
	}
	return listed, nil
}

// value: who reaches a port that listens, in the words of the list.
var reaches = map[domain.Reach]string{domain.OnMachine: contract.Local, domain.OnTailnet: contract.Private, domain.OnNetwork: contract.NeedsYou}

// invariant: the listeners are read by the program that lists them on the machine's kernel, as its user; on a Mac,
// `lsof` that prints nothing and exits 1 found nothing that listens. A kernel no program is known for, a run that
// fails otherwise, or a line read as no listener is unreadable, never a machine where nothing listens.
func (p *Ports) listeners(ctx context.Context, machine extension.Machine) ([]domain.Listener, error) {
	name := machine.Name()
	uname, err := p.run(ctx, machine, "uname", "-s")
	switch {
	case err != nil:
		return nil, contract.Unreadable.Because(name, err)
	case uname.Exit != 0:
		return nil, contract.Unreadable.Of(fmt.Sprintf("%s: `uname -s` answered exit %d", name, uname.Exit))
	}
	kernel := strings.TrimSpace(uname.Output)
	list, known := domain.Lists[kernel]
	if !known {
		return nil, contract.Unreadable.Of(fmt.Sprintf("%s: no program lists the listeners of %s", name, kernel))
	}
	ran, err := p.run(ctx, machine, list...)
	switch {
	case err != nil:
		return nil, contract.Unreadable.Because(name, err)
	case kernel == "Darwin" && ran.Exit == 1 && strings.TrimSpace(ran.Output) == "":
		return nil, nil
	case ran.Exit != 0:
		return nil, contract.Unreadable.Of(fmt.Sprintf("%s: `%s` answered exit %d", name, strings.Join(list, " "), ran.Exit))
	}
	heard, err := domain.Listeners(kernel, ran.Output)
	if err != nil {
		return nil, contract.Unreadable.Because(name, err)
	}
	return heard, nil
}

// invariant: a share reaches the audience it names, and the private network when it names none, as the command's
// words say: a default never reaches the internet. It is asked by the port's number typed again (`--confirm <port>`),
// which the call refuses to run without. A port already shared to that audience changes nothing. A share that was served before
// is taken back from the private network in the mode it was served in, before anything else is set: when the network
// does not take it back, nothing changes and the share is still what it was. A share beyond the machine needs Tailscale
// signed in, reads what the network serves before it takes a port, and never takes a port the network serves anything
// on: a private share is served on its own port, a public one on the first port the internet reaches that is free.
func (p *Ports) Share(ctx context.Context, machine extension.Machine, in contract.ShareInput) (contract.Ports, error) {
	if err := beside(machine); err != nil {
		return contract.Ports{}, err
	}
	name := machine.Name()
	port, err := domain.Shareable(in.Port)
	switch {
	case errors.Is(err, domain.ErrReserved):
		return contract.Ports{}, contract.Reserved.Of(name + ": " + in.Port)
	case err != nil:
		return contract.Ports{}, contract.NotAPort.Of(in.Port)
	}
	to := in.To
	if to == "" {
		to = contract.Unnamed
	}
	if !slices.Contains(contract.Audiences, to) {
		return contract.Ports{}, contract.UnknownAudience.Of(in.To)
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	current, shared := table.Share(port)
	if shared && current.To == to {
		return answer(name, table), nil
	}
	if to != contract.Local {
		if err := p.signedIn(ctx, machine); err != nil {
			return contract.Ports{}, err
		}
	}
	if shared && current.Entry != nil {
		if !p.remove(ctx, machine, *current.Entry) {
			return contract.Ports{}, contract.StillShared.Of(fmt.Sprintf("%s: %d, still reached by %s", name, port, current.To))
		}
		table = table.Without(port)
		if err := p.save(ctx, machine, table); err != nil {
			return contract.Ports{}, err
		}
	}
	if to == contract.Local {
		table = table.With(domain.Share{Port: port, To: to, Link: "http://localhost:" + strconv.Itoa(port)})
		return answer(name, table), p.save(ctx, machine, table)
	}
	net, err := p.tailnet(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	entry := domain.Entry{Port: port, Served: port, Funnel: to == contract.Public, Target: domain.Target(port)}
	switch {
	case entry.Funnel:
		free, found := net.Funnel()
		if !found {
			return contract.Ports{}, contract.NoFunnelPort.Of(fmt.Sprintf("%s: %d", name, port))
		}
		entry.Served = free
	case net.Holds(port):
		return contract.Ports{}, contract.Taken.Of(fmt.Sprintf("%s: %d", name, port))
	default:
		entry.Plain = table.Plain
	}
	link, err := p.serve(ctx, machine, entry)
	if err != nil {
		return contract.Ports{}, err
	}
	table = table.With(domain.Share{Port: port, To: to, Link: link, Entry: &entry})
	return answer(name, table), p.save(ctx, machine, table)
}

// invariant: `off` serves every private share of the machine, those made after it included, over plain http, and `on`
// over https; a public share stays https, the one scheme Funnel takes. A share served by the other scheme is taken
// back first by the scheme it was served in, then served by the new one: when the network does not take it back, it
// is still what it was and the switch stops there and says so. The scheme is kept before any share moves, so a share
// made after a switch that stopped is served by it.
func (p *Ports) HTTPS(ctx context.Context, machine extension.Machine, in contract.HTTPSInput) (contract.Ports, error) {
	if err := beside(machine); err != nil {
		return contract.Ports{}, err
	}
	name := machine.Name()
	if !slices.Contains(contract.Schemes, in.State) {
		return contract.Ports{}, contract.UnknownScheme.Of(in.State)
	}
	plain := in.State == "off"
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	if table.Plain != plain {
		table.Plain = plain
		if err := p.save(ctx, machine, table); err != nil {
			return contract.Ports{}, err
		}
	}
	for _, share := range table.Shares {
		if share.Entry == nil || share.Entry.Funnel || share.Entry.Plain == plain {
			continue
		}
		if !p.remove(ctx, machine, *share.Entry) {
			return contract.Ports{}, contract.StillShared.Of(fmt.Sprintf("%s: %d, still reached by %s", name, share.Port, share.To))
		}
		table = table.Without(share.Port)
		if err := p.save(ctx, machine, table); err != nil {
			return contract.Ports{}, err
		}
		entry := *share.Entry
		entry.Plain = plain
		link, err := p.serve(ctx, machine, entry)
		if err != nil {
			return contract.Ports{}, err
		}
		table = table.With(domain.Share{Port: share.Port, To: share.To, Link: link, Entry: &entry})
		if err := p.save(ctx, machine, table); err != nil {
			return contract.Ports{}, err
		}
	}
	return answer(name, table), nil
}

// invariant: the table of Tailscale of a machine the released Spwn still holds, This Mac's or one of a machine it
// runs, is the released Spwn's to write: every call that would write it is refused here, before anything runs, and a
// beat asks nothing.
func beside(machine extension.Machine) error {
	if machine.Released().Tailnet {
		return contract.Released.Of(machine.Name())
	}
	return nil
}

// value: the link the network printed once it serves the entry, or why it does not.
func (p *Ports) serve(ctx context.Context, machine extension.Machine, entry domain.Entry) (string, error) {
	name := machine.Name()
	ran, err := p.run(ctx, machine, set(entry)...)
	switch {
	case err != nil:
		return "", contract.Unreadable.Because(name, err)
	case ran.Exit == noProgram:
		return "", contract.NoTailscale.Of(name)
	case ran.Exit != 0:
		return "", contract.Refused.Of(fmt.Sprintf("%s: %s", name, firstLine(ran.Output, ran.Exit)))
	}
	return domain.Link(ran.Output, entry.Plain), nil
}

// invariant: unsharing forgets the share at once, so it is never shared again until asked; its entry is taken back
// from the private network in the mode it was served in, and one the network did not take back is owed, asked again at
// every beat, and holds its port from every other share until it goes.
func (p *Ports) Unshare(ctx context.Context, machine extension.Machine, in contract.PortInput) (contract.Ports, error) {
	if err := beside(machine); err != nil {
		return contract.Ports{}, err
	}
	name := machine.Name()
	port, err := domain.Port(in.Port)
	if err != nil {
		return contract.Ports{}, contract.NotAPort.Of(in.Port)
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	current, shared := table.Share(port)
	if !shared {
		return contract.Ports{}, contract.NotShared.Of(fmt.Sprintf("%s: %d", name, port))
	}
	table = table.Without(port)
	if current.Entry == nil || p.remove(ctx, machine, *current.Entry) {
		return answer(name, table), p.save(ctx, machine, table)
	}
	table = table.Owing(*current.Entry)
	if err := p.save(ctx, machine, table); err != nil {
		return contract.Ports{}, err
	}
	return contract.Ports{}, contract.StillShared.Of(fmt.Sprintf("%s: %d, still reached by %s", name, port, current.To))
}

func (p *Ports) Declare(ctx context.Context, machine extension.Machine, in contract.DeclareInput) (contract.Ports, error) {
	port, err := domain.Port(in.Port)
	if err != nil {
		return contract.Ports{}, contract.NotAPort.Of(in.Port)
	}
	if !slices.Contains(contract.Routes, in.Via) {
		return contract.Ports{}, contract.UnknownRoute.Of(in.Via)
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	table = table.Declaring(domain.Declared{Port: port, Via: in.Via, URL: in.URL})
	return answer(machine.Name(), table), p.save(ctx, machine, table)
}

func (p *Ports) Undeclare(ctx context.Context, machine extension.Machine, in contract.PortInput) (contract.Ports, error) {
	port, err := domain.Port(in.Port)
	if err != nil {
		return contract.Ports{}, contract.NotAPort.Of(in.Port)
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return contract.Ports{}, err
	}
	if !slices.ContainsFunc(table.Declared, func(d domain.Declared) bool { return d.Port == port }) {
		return contract.Ports{}, contract.NotDeclared.Of(fmt.Sprintf("%s: %d", machine.Name(), port))
	}
	table = table.Undeclaring(port)
	return answer(machine.Name(), table), p.save(ctx, machine, table)
}

// invariant: at each beat, every entry owed is asked of the network again, in the mode it was served in, and forgotten
// once the network no longer serves it; a share whose entry the network no longer serves, taken back outside Spwn or
// gone with the machine that served it, is forgotten and never served again by itself. A network that could not be
// read changes nothing, and a machine that shares nothing beyond itself is asked nothing.
func (p *Ports) Tick(ctx context.Context, machine extension.Machine, _ time.Time) error {
	if beside(machine) != nil {
		return nil
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	table, err := p.table(ctx, machine)
	if err != nil {
		return err
	}
	beyond := slices.ContainsFunc(table.Shares, func(s domain.Share) bool { return s.Entry != nil })
	if len(table.Owed) == 0 && !beyond {
		return nil
	}
	net, err := p.tailnet(ctx, machine)
	if err != nil {
		return err
	}
	owed := []domain.Entry{}
	for _, entry := range table.Owed {
		if net.Has(entry) {
			_, _ = p.run(ctx, machine, off(entry)...)
			owed = append(owed, entry)
		}
	}
	if len(owed) > 0 {
		if net, err = p.tailnet(ctx, machine); err != nil {
			return err
		}
	}
	next := domain.Table{Plain: table.Plain, Shares: []domain.Share{}, Declared: table.Declared, Owed: slices.DeleteFunc(owed, func(e domain.Entry) bool { return !net.Has(e) })}
	for _, share := range table.Shares {
		if share.Entry == nil || net.Has(*share.Entry) {
			next.Shares = append(next.Shares, share)
		}
	}
	return p.save(ctx, machine, next)
}

// value: what the page says on the overview: how many ports are shared, and how many of them the internet reaches.
func (p *Ports) Brief(ctx context.Context, machine extension.Machine) (string, error) {
	table, err := p.table(ctx, machine)
	if err != nil {
		return "Not read", nil
	}
	if len(table.Shares) == 0 {
		return "Nothing shared", nil
	}
	public := 0
	for _, share := range table.Shares {
		if share.To == contract.Public {
			public++
		}
	}
	line := strconv.Itoa(len(table.Shares)) + " shared"
	if public > 0 {
		line += " · " + strconv.Itoa(public) + " public"
	}
	return line, nil
}

// invariant: an entry is taken back only when the network serves it as Spwn set it: one gone already asks nothing, and
// one the network serves otherwise is someone else's and is never touched. It is taken back by the verb it was served
// by, and is gone once a read of the network after it no longer finds it; a network that cannot be read keeps it owed.
func (p *Ports) remove(ctx context.Context, machine extension.Machine, entry domain.Entry) bool {
	net, err := p.tailnet(ctx, machine)
	if err != nil {
		return false
	}
	if !net.Has(entry) {
		return true
	}
	_, _ = p.run(ctx, machine, off(entry)...)
	net, err = p.tailnet(ctx, machine)
	return err == nil && !net.Has(entry)
}

// invariant: every program the ports run on a machine answers within the bound, or is cut off there and named as the
// one that did not answer: a listener, Tailscale's status, what it serves, a share and a take-back alike.
func (p *Ports) run(ctx context.Context, machine extension.Machine, command ...string) (extension.Ran, error) {
	bounded, stop := context.WithTimeout(ctx, p.Bound)
	defer stop()
	ran, err := machine.Run(bounded, command...)
	if errors.Is(bounded.Err(), context.DeadlineExceeded) {
		return extension.Ran{}, domain.Unanswered(command, p.Bound.String())
	}
	return ran, err
}

func verb(entry domain.Entry) string {
	if entry.Funnel {
		return "funnel"
	}
	return "serve"
}

func scheme(entry domain.Entry) string {
	if entry.Plain {
		return "--http"
	}
	return "--https"
}

func set(entry domain.Entry) []string {
	return []string{"tailscale", verb(entry), "--bg", scheme(entry), strconv.Itoa(entry.Served), entry.Target}
}

func off(entry domain.Entry) []string {
	return []string{"tailscale", verb(entry), scheme(entry), strconv.Itoa(entry.Served), "off"}
}

// invariant: a machine whose Tailscale says it is logged out shares nothing beyond itself, and one with no Tailscale
// is refused as such.
func (p *Ports) signedIn(ctx context.Context, machine extension.Machine) error {
	ran, err := p.run(ctx, machine, status...)
	switch {
	case err != nil:
		return contract.Unreadable.Because(machine.Name(), err)
	case ran.Exit == noProgram:
		return contract.NoTailscale.Of(machine.Name())
	case ran.Exit != 0:
		return contract.SignedOut.Of(machine.Name())
	}
	return nil
}

func (p *Ports) tailnet(ctx context.Context, machine extension.Machine) (domain.Tailnet, error) {
	ran, err := p.run(ctx, machine, served...)
	switch {
	case err != nil:
		return domain.Tailnet{}, contract.Unreadable.Because(machine.Name(), err)
	case ran.Exit == noProgram:
		return domain.Tailnet{}, contract.NoTailscale.Of(machine.Name())
	case ran.Exit != 0:
		return domain.Tailnet{}, contract.Unreadable.Of(fmt.Sprintf("%s: `%s` answered exit %d", machine.Name(), strings.Join(served, " "), ran.Exit))
	}
	net, err := domain.Read(ran.Output)
	if err != nil {
		return domain.Tailnet{}, contract.Unreadable.Because(machine.Name(), err)
	}
	return net, nil
}

func (p *Ports) table(ctx context.Context, machine extension.Machine) (domain.Table, error) {
	said, err := machine.History(ctx, Kept)
	if err != nil {
		return domain.Table{}, contract.Unreadable.Because(machine.Name(), err)
	}
	var table domain.Table
	if len(said) == 0 {
		return table, nil
	}
	if err := json.Unmarshal(said[len(said)-1], &table); err != nil {
		return domain.Table{}, contract.Unreadable.Because(machine.Name(), err)
	}
	return table, nil
}

func (p *Ports) save(ctx context.Context, machine extension.Machine, table domain.Table) error {
	said, err := json.Marshal(table)
	if err != nil {
		return err
	}
	if err := machine.Remember(ctx, Kept, said); err != nil {
		return contract.Unreadable.Because(machine.Name(), err)
	}
	return nil
}

func answer(machine string, table domain.Table) contract.Ports {
	ports := contract.Ports{Machine: machine, HTTPS: !table.Plain, Shares: []contract.Shared{}, Declared: []contract.Declared{}, Owed: []contract.Owed{}, Listening: []contract.Listening{}}
	for _, share := range table.Shares {
		ports.Shares = append(ports.Shares, contract.Shared{Port: share.Port, To: share.To, Link: share.Link})
	}
	for _, declared := range table.Declared {
		ports.Declared = append(ports.Declared, contract.Declared(declared))
	}
	for _, entry := range table.Owed {
		to := contract.Private
		if entry.Funnel {
			to = contract.Public
		}
		ports.Owed = append(ports.Owed, contract.Owed{Port: entry.Port, Served: entry.Served, To: to})
	}
	return ports
}

func firstLine(output string, exit int) string {
	line, _, _ := strings.Cut(strings.TrimSpace(output), "\n")
	if line == "" {
		return "exit " + strconv.Itoa(exit)
	}
	return line
}
