package replaced_test

import (
	"context"
	"errors"
	"slices"
	"sync"
	"testing"
	"time"

	system "spwn.sh/core/engine/system/contract"
	systems "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/replaced"
	"spwn.sh/core/machine/machine/specs/gatewaytest"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

func released(world *mac.Released) (*replaced.Host, func() []system.Command) {
	runner := world.Runner()
	return &replaced.Host{Runner: runner, Installs: world.Installs(), Home: mac.Home, Env: mac.Owner}, runner.Asked
}

func notRead(t *testing.T, err error, reason string) {
	t.Helper()
	var said replaced.NotRead
	if !errors.As(err, &said) || said.Reason != reason {
		t.Errorf("got %v, want the reason %q", err, reason)
	}
}

// invariant: the host of the machines the released Spwn runs reads as every host reads: its half of the suite.
func TestTheReleasedHostReadsAsEveryHost(t *testing.T) {
	gatewaytest.Reads(t, func(t *testing.T, fleet ...domain.Machine) gateway.Host {
		world := &mac.Released{Agent: true}
		for _, machine := range fleet {
			world.Listed = append(world.Listed, mac.Listed{Name: machine.Name, State: string(machine.State)})
		}
		host, _ := released(world)
		return host
	})
}

// invariant: the machines of this Mac alone, sorted by name, listed by the released command line's one fixed line;
// a start, a stop and a delete refused in one sentence, word for word; a command run by one fixed line; a watch never
// faster than thirty seconds.
func TestTheReleasedHostReadsByFixedLines(t *testing.T) {
	ctx := context.Background()
	world := &mac.Released{Agent: true, Listed: []mac.Listed{
		{Name: "zeta", State: "running"}, {Name: "alpha", State: "stopped"}, {Name: "far", State: "running", Elsewhere: true}, {Name: "mid", State: "suspended"},
	}}
	host, asked := released(world)

	fleet, err := host.Machines(ctx)
	if err != nil || !slices.Equal(fleet, []domain.Machine{{Name: "alpha", State: domain.Stopped}, {Name: "mid", State: domain.Stopped}, {Name: "zeta", State: domain.Running}}) {
		t.Errorf("the fleet: got %+v, %v", fleet, err)
	}
	for does, err := range map[string]error{"start": host.Start(ctx, "alpha"), "stop": host.Stop(ctx, "zeta"), "delete": host.Delete(ctx, "zeta"), "rename": host.Rename(ctx, "alpha", "beta")} {
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.Released.Code || known.Mode.When != "this machine is still run by the released Spwn" {
			t.Errorf("%s: got %v", does, err)
		}
	}
	output, exit, err := host.Run(ctx, "zeta", []string{"uname"})
	if err != nil || output != "Linux\n" || exit != 0 {
		t.Errorf("run: got %q, %d, %v", output, exit, err)
	}
	want := []system.Command{
		{Program: mac.Station, Args: []string{"machines", "--this-mac", "--json"}, Env: mac.Owner, Most: 4 << 20},
		{Program: mac.SSH, Args: []string{"-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ControlMaster=no", "-o", "ConnectTimeout=5", "zeta", "--", "'uname'"}, Env: mac.Owner},
	}
	if got := asked(); !slices.EqualFunc(got, want, same) {
		t.Errorf("asked:\n got %v\nwant %v", systems.Words(got), systems.Words(want))
	}

	t.Run("a watch never lists faster than thirty seconds, whatever it is told", func(t *testing.T) {
		var mu sync.Mutex
		var waits []time.Duration
		ticks := make(chan time.Time)
		host := &replaced.Host{Runner: world.Runner(), Installs: world.Installs(), Home: mac.Home, Env: mac.Owner, Every: time.Millisecond, After: func(d time.Duration) <-chan time.Time {
			mu.Lock()
			waits = append(waits, d)
			mu.Unlock()
			return ticks
		}}
		watched, cancel := context.WithCancel(ctx)
		ended := make(chan error, 1)
		go func() { ended <- host.Watch(watched, func() {}) }()
		ticks <- time.Now()
		ticks <- time.Now()
		cancel()
		if err := <-ended; err != nil {
			t.Fatal(err)
		}
		mu.Lock()
		defer mu.Unlock()
		if len(waits) < 2 || slices.ContainsFunc(waits, func(d time.Duration) bool { return d < 30*time.Second }) {
			t.Errorf("waited %v", waits)
		}
	})
}

// invariant: the released command line runs once for every ask that comes while its last list is fresh, which they
// are all answered; once the list is no longer fresh it runs again, and a list that failed is never kept. A machine
// whose name the engine's own words refuse never fails the list: it is listed, saying why nothing is done to it here.
func TestTheReleasedHostListsOnceWhileItsListIsFresh(t *testing.T) {
	ctx := context.Background()
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
	runner := world.Runner()
	at := time.Unix(0, 0)
	host := &replaced.Host{Runner: runner, Installs: world.Installs(), Home: mac.Home, Env: mac.Owner, Fresh: replaced.Fresh, Now: func() time.Time { return at }}
	lists := func() int {
		return len(slices.DeleteFunc(runner.Asked(), func(c system.Command) bool { return c.Program != mac.Station }))
	}
	want := []domain.Machine{{Name: "dev", State: domain.Running}}
	answered := 0
	for range 12 {
		if fleet, err := host.Machines(ctx); err == nil && slices.Equal(fleet, want) {
			answered++
		}
	}
	if n := lists(); answered != 12 || n != 1 {
		t.Errorf("twelve asks while the list is fresh: %d answered the fleet, and %d lists ran, want 12 and 1", answered, n)
	}
	world.Listed = []mac.Listed{{Name: "Not A Name", State: "running"}}
	at = at.Add(replaced.Fresh)
	refused := []domain.Machine{{Name: "Not A Name", State: domain.Running, Refused: replaced.Unnamed}}
	if fleet, err := host.Machines(ctx); err != nil || !slices.Equal(fleet, refused) {
		t.Fatalf("a list holding a name the engine's words refuse = %+v, %v; want it answered, that machine shown with why nothing is done to it here", fleet, err)
	}
	if names, err := host.Listed(ctx); err != nil || !slices.Equal(names, []string{"Not A Name"}) {
		t.Fatalf("the names listed = %q, %v; want the name kept as the command line said it", names, err)
	}
	host.Runner = &systems.Runner{}
	at = at.Add(replaced.Fresh)
	if _, err := host.Machines(ctx); err == nil {
		t.Fatal("a list the engine cannot run was answered")
	}
	host.Runner = runner
	world.Listed = []mac.Listed{{Name: "lab", State: "stopped"}}
	fleet, err := host.Machines(ctx)
	if err != nil || !slices.Equal(fleet, []domain.Machine{{Name: "lab", State: domain.Stopped}}) {
		t.Errorf("after a list that failed: got %+v, %v", fleet, err)
	}
	if n := lists(); n != 3 {
		t.Errorf("ran %d lists, want 3: the first, the one with a name refused, and the one after the list that failed", n)
	}
}

// invariant: the released command line is run at its one place in the home the engine opened, `.local/bin/station`,
// by the absolute path of the file it leads to, whatever the PATH holds; only when that file and its folder are the
// owner's and no one else can change them, and while it is the file the first list read. Nothing at its place is a
// computer the released Spwn is not installed on, which runs none of its machines. Anything else is refused in one
// sentence, and nothing runs.
func TestTheReleasedCommandLineIsRunAtItsPlaceAlone(t *testing.T) {
	ctx := context.Background()
	place := mac.Station
	with := func(change func(*system.Installed)) systems.Installs {
		installed := mac.Installed
		change(&installed)
		return systems.Installs{place: installed}
	}
	for _, c := range []struct {
		name     string
		installs systems.Installs
		home     func(context.Context) (string, error)
		said     string
	}{
		{"another account's", with(func(i *system.Installed) { i.Owner = system.Other }), mac.Home, "the released command line at " + place + " is not run: " + place + " is not owned by the engine's account"},
		{"root's", with(func(i *system.Installed) { i.Owner = system.Root }), mac.Home, "the released command line at " + place + " is not run: " + place + " is not owned by the engine's account"},
		{"its group can change it", with(func(i *system.Installed) { i.Permissions = 0o775 }), mac.Home, "the released command line at " + place + " is not run: " + place + " can be changed by others than its owner"},
		{"it cannot run", with(func(i *system.Installed) { i.Permissions = 0o644 }), mac.Home, "the released command line at " + place + " is not run: " + place + " cannot be run"},
		{"anyone can change its folder", with(func(i *system.Installed) { i.FolderPermissions = 0o757 }), mac.Home, "the released command line at " + place + " is not run: " + mac.Owned + "/.local/bin can be changed by others than its owner"},
		{"its folder is another account's", with(func(i *system.Installed) { i.FolderOwner = system.Other }), mac.Home, "the released command line at " + place + " is not run: " + mac.Owned + "/.local/bin is not owned by the engine's account"},
		{"no home opened", (&mac.Released{}).Installs(), func(context.Context) (string, error) { return "", errors.New("the home is no whole path") }, "the released command line is not run: the home is no whole path"},
		{"a home not whole", (&mac.Released{}).Installs(), func(context.Context) (string, error) { return "home/owner", nil }, "the released command line is not run: the home home/owner is no whole path"},
	} {
		t.Run(c.name, func(t *testing.T) {
			world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
			runner := world.Runner()
			host := &replaced.Host{Runner: runner, Installs: c.installs, Home: c.home, Env: mac.Owner}
			if _, err := host.Machines(ctx); err == nil || err.Error() != c.said {
				t.Errorf("got %v, want %q", err, c.said)
			}
			if asked := runner.Asked(); len(asked) != 0 {
				t.Errorf("ran %v", systems.Words(asked))
			}
		})
	}

	t.Run("nothing at its place lists no machine, and runs nothing", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
		runner := world.Runner()
		host := &replaced.Host{Runner: runner, Installs: systems.Installs{}, Home: mac.Home, Env: mac.Owner}
		if fleet, err := host.Machines(ctx); err != nil || len(fleet) != 0 {
			t.Errorf("got %+v, %v, want no machine", fleet, err)
		}
		if asked := runner.Asked(); len(asked) != 0 {
			t.Errorf("ran %v", systems.Words(asked))
		}
	})

	t.Run("a link to the program of the released app is run by the path it leads to", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
		runner := world.Runner()
		bundled := mac.Owned + "/Applications/Spwn.app/Contents/MacOS/Spwn Engine"
		runner.Programs[bundled] = runner.Programs[place]
		delete(runner.Programs, place)
		host := &replaced.Host{Runner: runner, Installs: with(func(i *system.Installed) { i.Path = bundled }), Home: mac.Home, Env: mac.Owner}
		if fleet, err := host.Machines(ctx); err != nil || len(fleet) != 1 {
			t.Fatalf("got %+v, %v", fleet, err)
		}
		if asked := runner.Asked(); len(asked) != 1 || asked[0].Program != bundled {
			t.Errorf("ran %v, want the program the link leads to", systems.Words(asked))
		}
	})

	t.Run("a file swapped since the first list is refused", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "dev", State: "running"}}}
		runner := world.Runner()
		installs := (&mac.Released{}).Installs()
		host := &replaced.Host{Runner: runner, Installs: installs, Home: mac.Home, Env: mac.Owner}
		if _, err := host.Machines(ctx); err != nil {
			t.Fatal(err)
		}
		swapped := mac.Installed
		swapped.File.Inode++
		installs[place] = swapped
		want := "the released command line at " + place + " is not run: " + place + " is not the file it was when the engine first read it"
		if _, err := host.Machines(ctx); err == nil || err.Error() != want {
			t.Errorf("got %v, want %q", err, want)
		}
		if asked := runner.Asked(); len(asked) != 1 {
			t.Errorf("ran %d lists, want the first alone", len(asked))
		}
	})
}

// invariant: a login is run by the system's own `ssh` at `/usr/bin/ssh` alone, whatever the PATH holds first: an
// `ssh` first on the owner's PATH never runs. That file is read through the door before every login: only when it and
// its folder are root's and no one else can change them, and while it is the file the first login read; anything
// else, nothing there included, is refused in one sentence, and nothing runs.
func TestALoginIsRunByTheSystemsSSHAlone(t *testing.T) {
	ctx := context.Background()
	refusedAt := "the login program at " + mac.SSH + " is not run: "

	t.Run("an ssh first on the PATH never runs", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}}}
		runner := world.Runner()
		first := "/proof/first/ssh"
		runner.Programs[first] = systems.Program{Says: "Linux\n"}
		env := []string{"HOME=" + mac.Owned, "PATH=/proof/first:/usr/bin:/bin"}
		host := &replaced.Host{Runner: runner, Installs: world.Installs(), Home: mac.Home, Env: env}
		if output, _, err := host.Run(ctx, "zeta", []string{"uname"}); err != nil || output != "Linux\n" {
			t.Errorf("got %q, %v", output, err)
		}
		if asked := runner.Asked(); len(asked) != 1 || asked[0].Program != mac.SSH {
			t.Errorf("ran %v, want %s alone", systems.Words(asked), mac.SSH)
		}
	})

	with := func(change func(*system.Installed)) systems.Installs {
		login := mac.Login
		change(&login)
		return systems.Installs{mac.Station: mac.Installed, mac.SSH: login}
	}
	for _, c := range []struct {
		name     string
		installs systems.Installs
		said     string
	}{
		{"the engine's account's", with(func(i *system.Installed) { i.Owner = system.Self }), refusedAt + mac.SSH + " is not owned by root"},
		{"another account's", with(func(i *system.Installed) { i.Owner = system.Other }), refusedAt + mac.SSH + " is not owned by root"},
		{"its group can change it", with(func(i *system.Installed) { i.Permissions = 0o775 }), refusedAt + mac.SSH + " can be changed by others than its owner"},
		{"it cannot run", with(func(i *system.Installed) { i.Permissions = 0o644 }), refusedAt + mac.SSH + " cannot be run"},
		{"its folder is the engine's account's", with(func(i *system.Installed) { i.FolderOwner = system.Self }), refusedAt + "/usr/bin is not owned by root"},
		{"anyone can change its folder", with(func(i *system.Installed) { i.FolderPermissions = 0o757 }), refusedAt + "/usr/bin can be changed by others than its owner"},
		{"nothing there", systems.Installs{mac.Station: mac.Installed}, refusedAt + "nothing is installed there"},
	} {
		t.Run(c.name, func(t *testing.T) {
			world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}}}
			runner := world.Runner()
			host := &replaced.Host{Runner: runner, Installs: c.installs, Home: mac.Home, Env: mac.Owner}
			if _, _, err := host.Run(ctx, "zeta", []string{"uname"}); err == nil || err.Error() != c.said {
				t.Errorf("got %v, want %q", err, c.said)
			}
			if asked := runner.Asked(); len(asked) != 0 {
				t.Errorf("ran %v", systems.Words(asked))
			}
		})
	}

	t.Run("a file swapped since the first login is refused", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}}}
		runner := world.Runner()
		installs := world.Installs()
		host := &replaced.Host{Runner: runner, Installs: installs, Home: mac.Home, Env: mac.Owner}
		if _, _, err := host.Run(ctx, "zeta", []string{"uname"}); err != nil {
			t.Fatal(err)
		}
		swapped := mac.Login
		swapped.File.Inode++
		installs[mac.SSH] = swapped
		want := refusedAt + mac.SSH + " is not the file it was when the engine first read it"
		if _, _, err := host.Run(ctx, "zeta", []string{"uname"}); err == nil || err.Error() != want {
			t.Errorf("got %v, want %q", err, want)
		}
		if asked := runner.Asked(); len(asked) != 1 {
			t.Errorf("ran %d logins, want the first alone", len(asked))
		}
	})

	t.Run("a proof that says so runs the one at its place in the home, the engine's account's", func(t *testing.T) {
		world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}}}
		runner := world.Runner()
		proved := mac.Owned + "/.local/bin/ssh"
		runner.Programs[proved] = runner.Programs[mac.SSH]
		delete(runner.Programs, mac.SSH)
		login := mac.Installed
		login.Path, login.File.Inode = proved, 12
		host := &replaced.Host{Runner: runner, Installs: systems.Installs{mac.Station: mac.Installed, proved: login}, Home: mac.Home, Env: mac.Owner, ProvedSSH: true}
		if output, _, err := host.Run(ctx, "zeta", []string{"uname"}); err != nil || output != "Linux\n" {
			t.Errorf("got %q, %v", output, err)
		}
		if asked := runner.Asked(); len(asked) != 1 || asked[0].Program != proved {
			t.Errorf("ran %v, want %s", systems.Words(asked), proved)
		}
	})
}

func same(a, b system.Command) bool {
	return a.Program == b.Program && slices.Equal(a.Args, b.Args) && slices.Equal(a.Env, b.Env) && a.Most == b.Most && a.Dir == b.Dir
}

// invariant: with the released Spwn stopped its key agent is gone: the machines are still listed, each command in
// one is not read with that reason, and once it is back they are read again by the same host, nothing restarted.
func TestAMachineIsNotReadWhileTheReleasedSpwnIsStopped(t *testing.T) {
	ctx := context.Background()
	world := &mac.Released{Listed: []mac.Listed{{Name: "one", State: "running"}, {Name: "two", State: "running"}, {Name: "three", State: "running"}}}
	host, _ := released(world)
	fleet, err := host.Machines(ctx)
	if err != nil || len(fleet) != 3 {
		t.Fatalf("got %+v, %v", fleet, err)
	}
	for _, machine := range fleet {
		_, _, err := host.Run(ctx, machine.Name, []string{"uname"})
		notRead(t, err, "the released Spwn's key agent does not answer")
	}
	world.Agent = true
	for _, machine := range fleet {
		if output, _, err := host.Run(ctx, machine.Name, []string{"uname"}); err != nil || output != "Linux\n" {
			t.Errorf("%s: got %q, %v", machine.Name, output, err)
		}
	}
}

// invariant: a machine whose host key changed, or has none pinned, is refused and never trusted: the pin file is
// left as it was, byte for byte.
func TestAMachineWhoseHostKeyChangedIsRefusedAndThePinsKept(t *testing.T) {
	ctx := context.Background()
	pins := []byte("zeta ssh-ed25519 AAAAold\n")
	world := &mac.Released{Agent: true, Pins: slices.Clone(pins), Changed: map[string]bool{"zeta": true}, Unpinned: map[string]bool{"new": true},
		Listed: []mac.Listed{{Name: "zeta", State: "running"}, {Name: "new", State: "running"}}}
	host, _ := released(world)
	_, _, err := host.Run(ctx, "zeta", []string{"uname"})
	notRead(t, err, "its host key changed since it was pinned, and it is not trusted")
	_, _, err = host.Run(ctx, "new", []string{"uname"})
	notRead(t, err, "its host key is not the one pinned, and it is not trusted")
	if !slices.Equal(world.Pins, pins) {
		t.Errorf("the pins are now %q", world.Pins)
	}
}

// invariant: a login that would ask a person for anything fails at once instead, and says why; nothing waits.
func TestALoginThatWouldAskFailsAndSaysSo(t *testing.T) {
	ctx := context.Background()
	world := &mac.Released{Agent: true, Asking: map[string]bool{"zeta": true}, Listed: []mac.Listed{{Name: "zeta", State: "running"}}}
	host, _ := released(world)
	_, _, err := host.Run(ctx, "zeta", []string{"uname"})
	notRead(t, err, "it refused every key, and nothing is asked in their place")
	if world.Asked != 0 {
		t.Errorf("a person was asked %d times", world.Asked)
	}
}

// invariant: at most one login runs on a machine at a time, however many commands are asked of it at once.
func TestOneLoginPerMachineAtATime(t *testing.T) {
	ctx := context.Background()
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: "zeta", State: "running"}, {Name: "alpha", State: "running"}}}
	host, _ := released(world)
	var running sync.WaitGroup
	for range 4 {
		for _, name := range []string{"zeta", "alpha"} {
			running.Go(func() { _, _, _ = host.Run(ctx, name, []string{"uname"}) })
		}
	}
	running.Wait()
	if world.MostAtOnce != 1 {
		t.Errorf("%d logins ran at once on one machine", world.MostAtOnce)
	}
}

// value: a computer that keeps the context and the environment of each program it is asked to run, and answers an
// empty fleet.
type kept struct {
	mu        sync.Mutex
	deadlines []time.Duration
	envs      [][]string
}

func (k *kept) Run(ctx context.Context, command system.Command) (system.Ran, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	left := time.Duration(-1)
	if deadline, ok := ctx.Deadline(); ok {
		left = time.Until(deadline)
	}
	k.deadlines = append(k.deadlines, left)
	k.envs = append(k.envs, command.Env)
	return system.Ran{Output: `{"macs":[]}`}, nil
}

// invariant: each program the host runs is given a deadline of its own, however long its caller waits, and the
// three names of the owner's environment it needs, PATH, HOME and SSH_AUTH_SOCK, and nothing else of it.
func TestEachProgramIsBoundAndHandedThreeNames(t *testing.T) {
	computer := &kept{}
	host := &replaced.Host{Runner: computer, Installs: (&mac.Released{}).Installs(), Home: mac.Home, Env: []string{
		"HOME=/home/owner", "AWS_SECRET_ACCESS_KEY=secret", "PATH=/released/bin:/usr/bin", "STATION_ENGINE_SOCKET=/tmp/s", "SSH_AUTH_SOCK=/tmp/agent", "PATHS=/x",
	}}
	if _, err := host.Machines(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, _, err := host.Run(context.Background(), "zeta", []string{"uname"}); err != nil {
		t.Fatal(err)
	}
	want := []string{"HOME=/home/owner", "PATH=/released/bin:/usr/bin", "SSH_AUTH_SOCK=/tmp/agent"}
	for i, env := range computer.envs {
		if !slices.Equal(env, want) {
			t.Errorf("program %d was handed %v, want %v", i, env, want)
		}
	}
	for i, left := range computer.deadlines {
		if left <= 0 || left > time.Minute {
			t.Errorf("program %d was run with %v left, want a deadline of a minute at most", i, left)
		}
	}
	if len(computer.envs) != 2 {
		t.Errorf("%d programs ran, want 2", len(computer.envs))
	}
}

// invariant: the host hands every job the released Spwn owns on this Mac, by its catalogue: the bare engine's, the
// key agent's it retired, the menu bar's, every job under the bundle of Spwn.app, and the job a setting of it writes;
// and none of another app. Spwn Next's own id opens the bundle's: a part checks its own first.
func TestTheHostHandsEveryJobTheReleasedSpwnOwns(t *testing.T) {
	held := extension.Released{Labels: replaced.Labels}
	for _, label := range []string{"com.jterrazz.station.engine", "com.jterrazz.station.agent", "com.jterrazz.station.menubar", "com.jterrazz.spwn.engine", "com.jterrazz.spwn.other", "ai.jterrazz.lock-after-login", "COM.JTERRAZZ.STATION.ENGINE", "com.jterrazz.station.engine."} {
		if !held.Owns(label) {
			t.Errorf("the released Spwn's job %s is not handed", label)
		}
	}
	for _, label := range []string{"sh.spwn.next", "com.example.sync", "com.jterrazz.stationery", "ai.jterrazz.other"} {
		if held.Owns(label) {
			t.Errorf("the job %s is handed as the released Spwn's", label)
		}
	}
}
