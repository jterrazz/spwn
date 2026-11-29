package fake

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"slices"
	"strconv"
	"strings"
	"sync"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

var (
	ErrNoGuest      = errors.New("no guest answers at this address")
	ErrClosed       = errors.New("the guest connection is closed")
	ErrNotListening = errors.New("nothing listens on this guest port")
	ErrRefused      = errors.New("the guest connection is refused, as the world scripted it")
	ErrDropped      = errors.New("the guest connection dropped")
)

type Answer struct {
	Code           int
	Stdout, Stderr string
}

type File struct {
	Data []byte
	Mode fs.FileMode
}

type VM struct {
	mu      sync.Mutex
	answers map[string]Answer
	// value: the lines that power the VM off once answered.
	poweroffs map[string]bool
	received  map[string][]byte
	files     map[string]File
	listeners map[int]string
}

func NewVM() *VM {
	// invariant: a guest's system powers its VM off by its own poweroff line,
	// unless the world scripts that line another answer.
	v := &VM{answers: map[string]Answer{}, poweroffs: map[string]bool{}, received: map[string][]byte{}, files: map[string]File{}, listeners: map[int]string{}}
	for _, k := range []catalog.MachineKind{catalog.Linux, catalog.MacOS} {
		v.answers[catalog.PoweroffLine(k)] = Answer{}
		v.poweroffs[catalog.PoweroffLine(k)] = true
	}
	return v
}

func (v *VM) Program(line string, a Answer) {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.answers[line] = a
	delete(v.poweroffs, line)
}

func (v *VM) Serve(port int, greeting string) {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.listeners[port] = greeting
}

func (v *VM) Received(line string) []byte {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.received[line]
}

func (v *VM) File(path string) (File, bool) {
	v.mu.Lock()
	defer v.mu.Unlock()
	f, ok := v.files[path]
	return f, ok
}

type Guests struct {
	// invariant: the guests of the world's VMs: a VM whose slice has a guest
	// answers what it says, one with none is not reached. A name the Mac
	// dialing holds is its own VM, whoever else holds one of that name.
	w   *world.World
	mac string
	mu  sync.Mutex
	vms map[string]*VM
	// value: the line station's own session runs on in a guest.
	session string
}

func (g *Guests) Serving(session string) *Guests {
	g.session = session
	return g
}

func GuestsOf(w *world.World, mac string) *Guests {
	return &Guests{w: w, mac: mac, vms: map[string]*VM{}}
}

func NewGuests() *Guests { return GuestsOf(&world.World{ThisMac: "this-mac"}, "this-mac") }

func (g *Guests) Add(vm string) *VM {
	g.w.Lock()
	if g.w.HolderFrom(g.mac, vm) == "" {
		g.w.Mac(g.w.ThisMac).VMs[vm] = &world.VM{}
	}
	g.w.Macs[g.w.HolderFrom(g.mac, vm)].VMs[vm].Guest = &world.Guest{}
	g.w.Unlock()
	g.mu.Lock()
	defer g.mu.Unlock()
	v := NewVM()
	g.vms[vm] = v
	return v
}

func (g *Guests) notApproved(vm string) bool {
	g.w.Lock()
	defer g.w.Unlock()
	mac := g.w.HolderFrom(g.mac, vm)
	return mac != "" && g.w.Macs[mac].LocalNetwork == machines.LocalNetworkNotApproved
}

func (g *Guests) answering(vm string) (*world.Guest, bool) {
	g.w.Lock()
	defer g.w.Unlock()
	mac := g.w.HolderFrom(g.mac, vm)
	if mac == "" || g.w.Macs[mac].VMs[vm].Guest == nil {
		return nil, false
	}
	return g.w.Macs[mac].VMs[vm].Guest, true
}

func (g *Guests) Dial(_ context.Context, t contract.GuestTarget) (contract.Guest, error) {
	refused, noRoute := func() (bool, bool) {
		g.w.Lock()
		defer g.w.Unlock()
		return g.w.Fails("Guest.Dial"), g.w.Fails("Guest.NoRoute")
	}()
	if refused {
		return nil, ErrRefused
	}
	if noRoute || g.notApproved(t.VM) {
		return nil, &contract.NoRouteError{Err: fmt.Errorf("dial tcp %s: connect: no route to address", t.Address)}
	}
	wg, ok := g.answering(t.VM)
	if !ok {
		return nil, ErrNoGuest
	}
	g.w.Lock()
	login, closed, user := wg.Login, wg.Closed, wg.User
	g.w.Unlock()
	if closed {
		return nil, fmt.Errorf("%w: %s takes no login since its lockdown was cut", contract.ErrLoginRefused, t.VM)
	}
	if login != nil && (t.Password == "" || t.User != login.User || t.Password != login.Password) {
		return nil, fmt.Errorf("%w: %s takes only its image's own login", contract.ErrLoginRefused, t.VM)
	}
	// invariant: a guest the world names the account of takes no password,
	// and station's key as that account alone.
	if login == nil && user != "" && t.Password != "" {
		return nil, fmt.Errorf("%w: %s takes no password", contract.ErrLoginRefused, t.VM)
	}
	if login == nil && user != "" && t.User != user {
		return nil, fmt.Errorf("%w: %s takes station's key as %s alone", contract.ErrLoginRefused, t.VM, user)
	}
	answers := wg.Answers
	g.mu.Lock()
	v, ok := g.vms[t.VM]
	if !ok {
		v = NewVM()
		for line, a := range answers {
			v.answers[line] = Answer{Code: a.Code, Stdout: a.Stdout, Stderr: a.Stderr}
			v.poweroffs[line] = a.Poweroff
		}
		g.vms[t.VM] = v
	}
	g.mu.Unlock()
	serving := g.session
	if wg.Replaced {
		serving = ""
	}
	return &guest{vm: v, name: t.VM, mac: g.mac, w: g.w, serving: serving, fresh: wg.Fresh, done: make(chan struct{})}, nil
}

type guest struct {
	vm   *VM
	name string
	mac  string
	w    *world.World
	// value: the line of station's own session, which this guest runs as its
	// image installs it; empty when its tooling replaced station's guest.
	serving string
	// value: a guest made from station's image: a line no answer scripts
	// succeeds, as the image's own commands do; `true` succeeds on any guest.
	fresh bool
	done  chan struct{}
	once  sync.Once
}

// invariant: station's session in the fake guest says it is ready, reports
// what listens in its VM of the world, as the guest's first scan does, takes
// whatever the engine writes, keeping the last hello line in its VM of the
// world as the guest keeps its placement, and lasts until the connection
// closes.
func (c *guest) serve(ctx context.Context, cmd contract.GuestCommand) (contract.GuestResult, error) {
	if cmd.Stdin != nil {
		go func() {
			lines := bufio.NewReader(cmd.Stdin)
			for {
				line, err := lines.ReadBytes('\n')
				c.hello(line)
				if err != nil {
					return
				}
			}
		}()
	}
	if cmd.Stdout != nil {
		if _, err := cmd.Stdout.Write(append([]byte(`{"v":1,"type":"ready"}`+"\n"), c.snapshot()...)); err != nil {
			return contract.GuestResult{}, err
		}
	}
	select {
	case <-ctx.Done():
	case <-c.done:
	}
	return contract.GuestResult{}, nil
}

func (c *guest) hello(line []byte) {
	var m struct {
		Type string `json:"type"`
	}
	if json.Unmarshal(line, &m) != nil || m.Type != "hello" {
		return
	}
	c.w.Lock()
	defer c.w.Unlock()
	if mac := c.w.Holder(c.name); mac != "" {
		c.w.Macs[mac].VMs[c.name].Hello = json.RawMessage(strings.TrimSpace(string(line)))
	}
}

// invariant: a guest reports a port once: a container's published port is
// named by its container, over the proxy its engine may run on it.
func (c *guest) snapshot() []byte {
	c.w.Lock()
	found := c.w.Reported(c.name)
	c.w.Unlock()
	line, err := json.Marshal(map[string]any{"v": 1, "type": "snapshot", "ports": found})
	if err != nil {
		return nil
	}
	return append(line, '\n')
}

var ErrGuestBroke = errors.New("the guest connection broke, as the world scripted it")

func (v *VM) answer(line string) (a Answer, poweroff, ok bool) {
	if a, ok := v.answers[line]; ok {
		return a, v.poweroffs[line], true
	}
	for pattern, a := range v.answers {
		if prefix, wild := strings.CutSuffix(pattern, "*"); wild && strings.HasPrefix(line, prefix) {
			return a, v.poweroffs[pattern], true
		}
	}
	return Answer{}, false, false
}

// invariant: a scripted Guest.Exec fault breaks a command the guest answers;
// a line it does not know spends no fault.
func (c *guest) fails() bool {
	c.w.Lock()
	defer c.w.Unlock()
	return c.w.Fails("Guest.Exec")
}

// invariant: a guest that powers its VM off ends the VM's run as a guest
// poweroff, and the connection with it.
func (c *guest) poweroff() {
	c.w.Lock()
	if mac := c.w.HolderFrom(c.mac, c.name); mac != "" {
		if v := c.w.Macs[mac].VMs[c.name]; v.Running() {
			v.PID, v.Ended = 0, &machines.RunEnd{Reason: machines.GuestPoweroff}
		}
	}
	c.w.Unlock()
	_ = c.Close()
}

func (c *guest) closed() bool {
	select {
	case <-c.done:
		return true
	default:
		return false
	}
}

func (c *guest) Exec(ctx context.Context, cmd contract.GuestCommand) (contract.GuestResult, error) {
	if c.closed() {
		return contract.GuestResult{}, ErrClosed
	}
	if cmd.Line == c.serving && c.serving != "" {
		return c.serve(ctx, cmd)
	}
	if cmd.Line != "true" {
		c.ran(cmd.Line)
	}
	if res, ok, err := c.lockdown(cmd); ok {
		return res, err
	}
	var in []byte
	if cmd.Stdin != nil {
		var err error
		if in, err = io.ReadAll(cmd.Stdin); err != nil {
			return contract.GuestResult{}, err
		}
	}
	c.vm.mu.Lock()
	a, poweroff, ok := c.vm.answer(cmd.Line)
	c.vm.mu.Unlock()
	switch {
	case !ok && (c.fresh || cmd.Line == "true"):
	case !ok:
		a = Answer{Code: 127, Stderr: cmd.Line + ": not found\n"}
	case c.fails():
		return contract.GuestResult{}, ErrGuestBroke
	default:
		c.vm.mu.Lock()
		c.vm.received[cmd.Line] = in
		c.vm.mu.Unlock()
	}
	res := contract.GuestResult{Code: a.Code, Stdout: a.Stdout, Stderr: a.Stderr}
	if cmd.Stdout != nil {
		if _, err := cmd.Stdout.Write([]byte(a.Stdout)); err != nil {
			return contract.GuestResult{}, err
		}
		res.Stdout = ""
	}
	if cmd.Stderr != nil {
		if _, err := cmd.Stderr.Write([]byte(a.Stderr)); err != nil {
			return contract.GuestResult{}, err
		}
		res.Stderr = ""
	}
	if poweroff {
		c.poweroff()
	}
	if len(res.Stdout) > contract.GuestOutputMost || len(res.Stderr) > contract.GuestOutputMost {
		res.Stdout, res.Stderr = res.Stdout[:min(len(res.Stdout), contract.GuestOutputMost)], res.Stderr[:min(len(res.Stderr), contract.GuestOutputMost)]
		return res, &contract.OutputTooLargeError{VM: c.name}
	}
	return res, nil
}

// value: the folder a fake lockdown is put in.
const lockdownFolder = "/tmp/station.fake"

// invariant: a guest plays its image's lockdown: the folder it is put in,
// the script, which closes the image's login, then ends with the key in and
// its marker last, unless the world cuts it, and the marker's read; the key
// goes to the image's own account, the one it then takes it as. An image
// without that account, refused before its lock, and a cut before its
// lock leave the image's login; one before its key, one that
// never finishes, or a connection dropped once its new host key is printed,
// leaves no login at all; one after it, the key without the marker.
func (c *guest) lockdown(cmd contract.GuestCommand) (contract.GuestResult, bool, error) {
	switch cmd.Line {
	case catalog.LockdownFolder:
		return contract.GuestResult{Stdout: lockdownFolder + "\n"}, true, nil
	case catalog.LockedLine:
		c.w.Lock()
		defer c.w.Unlock()
		if g := c.state(); g != nil && (g.Login != nil || g.Unlocked || g.Closed) {
			return contract.GuestResult{Code: 1}, true, nil
		}
		return contract.GuestResult{}, true, nil
	case catalog.LockdownLine(lockdownFolder):
	default:
		return contract.GuestResult{}, false, nil
	}
	values := []string{"", "", ""}
	if cmd.Stdin != nil {
		read, _ := io.ReadAll(cmd.Stdin)
		values = append(strings.Split(string(read), "\n"), values...)
	}
	c.w.Lock()
	defer c.w.Unlock()
	g := c.state()
	if g == nil {
		return contract.GuestResult{Code: 1, Stderr: "no guest\n"}, true, nil
	}
	account := values[1]
	if g.Login != nil && g.Login.User != account {
		return contract.GuestResult{Code: 1, Stderr: "the image has no account " + account + ": a fetched macOS guest is its image's own account\n"}, true, nil
	}
	cut := ""
	if len(c.w.LockdownCuts) > 0 {
		cut, c.w.LockdownCuts = c.w.LockdownCuts[0], c.w.LockdownCuts[1:]
	}
	switch cut {
	case world.CutBeforeLock:
		return contract.GuestResult{Code: 1, Stderr: "the lockdown was cut before its lock\n"}, true, nil
	case world.CutBeforeKey:
		g.Login, g.Closed = nil, true
		return contract.GuestResult{Code: 1, Stderr: "the lockdown was cut before its key\n"}, true, nil
	case world.CutNeverEnds:
		g.Login, g.Closed = nil, true
		return contract.GuestResult{}, true, context.DeadlineExceeded
	case world.CutDropsAfterPrint:
		g.Login, g.Closed = nil, true
		g.HostKeys++
		return contract.GuestResult{Stdout: HostKey(c.name, g.HostKeys)}, true, ErrDropped
	case world.CutAfterKey:
		g.Login, g.Unlocked, g.Closed, g.User = nil, true, false, account
		g.HostKeys++
		return contract.GuestResult{Code: 1, Stdout: HostKey(c.name, g.HostKeys), Stderr: "the lockdown was cut after its key\n"}, true, nil
	case world.CutUnmarked:
		g.Login, g.Unlocked, g.Closed, g.User = nil, true, false, account
		g.HostKeys++
		return contract.GuestResult{Stdout: HostKey(c.name, g.HostKeys)}, true, nil
	}
	g.Login, g.Unlocked, g.Closed, g.User = nil, false, false, account
	g.HostKeys++
	return contract.GuestResult{Stdout: HostKey(c.name, g.HostKeys)}, true, nil
}

func HostKey(vm string, n int) string {
	// value: the ed25519 host key line a guest serves once its nth lockdown
	// made it, the clone's own at 0, its 32 bytes drawn from the VM's name
	// and n.
	raw := sha256.Sum256([]byte(vm + "#" + strconv.Itoa(n)))
	blob := binary.BigEndian.AppendUint32(nil, uint32(len("ssh-ed25519")))
	blob = append(blob, "ssh-ed25519"...)
	blob = binary.BigEndian.AppendUint32(blob, uint32(len(raw)))
	blob = append(blob, raw[:]...)
	return "ssh-ed25519 " + base64.StdEncoding.EncodeToString(blob) + " root@" + vm + "\n"
}

func (c *guest) state() *world.Guest {
	if mac := c.w.HolderFrom(c.mac, c.name); mac != "" {
		return c.w.Macs[mac].VMs[c.name].Guest
	}
	return nil
}

func (c *guest) ran(line string) {
	c.w.Lock()
	defer c.w.Unlock()
	if mac := c.w.HolderFrom(c.mac, c.name); mac != "" {
		if g := c.w.Macs[mac].VMs[c.name].Guest; g != nil {
			g.Ran = append(g.Ran, line)
		}
	}
}

func (c *guest) Forward(_ context.Context, _ string, port int) (io.ReadWriteCloser, error) {
	if c.closed() {
		return nil, ErrClosed
	}
	c.vm.mu.Lock()
	greeting, ok := c.vm.listeners[port]
	c.vm.mu.Unlock()
	if !ok {
		greeting, ok = c.answers(port)
	}
	if !ok {
		return nil, errors.Join(ErrNotListening, errors.New("port "+strconv.Itoa(port)))
	}
	return &stream{Reader: strings.NewReader(greeting + "\n")}, nil
}

// value: what a program that is no web server answers first, by its name.
func speaksFirst(process string) (string, bool) {
	switch process {
	case "redis-server":
		return "-ERR unknown command 'HEAD'", true
	case "sshd":
		return "SSH-2.0-OpenSSH_9.6", true
	}
	return "", false
}

// invariant: a port the world says listens in the VM answers as a web
// server does, the dev server a workspace runs, unless its program is one
// that speaks its own protocol first; a port a story scripts answers its
// own greeting.
func (c *guest) answers(port int) (string, bool) {
	c.w.Lock()
	defer c.w.Unlock()
	for _, l := range c.w.Listening(c.name) {
		if l.Port == port {
			if g, ok := speaksFirst(l.Process); ok {
				return g, true
			}
			return "HTTP/1.1 200 OK", true
		}
	}
	if slices.ContainsFunc(c.w.Containers(c.name), func(k world.Container) bool { return slices.Contains(k.Shared, port) }) {
		return "HTTP/1.1 200 OK", true
	}
	return "", false
}

type stream struct{ *strings.Reader }

func (s *stream) Write(p []byte) (int, error) { return len(p), nil }
func (s *stream) Close() error                { return nil }

func (c *guest) Put(_ context.Context, path string, data []byte, mode fs.FileMode) error {
	if c.closed() {
		return ErrClosed
	}
	c.vm.mu.Lock()
	defer c.vm.mu.Unlock()
	c.vm.files[path] = File{Data: append([]byte(nil), data...), Mode: mode}
	return nil
}

func (c *guest) Close() error {
	c.once.Do(func() { close(c.done) })
	return nil
}

func (c *guest) Done() <-chan struct{} { return c.done }
