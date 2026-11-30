package specs_test

import (
	"context"
	"strings"
	"testing"

	systemcontract "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
)

// value: the owner's own ssh configuration of the proofs, which declares `build` with settings of his.
const hisBuild = "Host build\n  HostName 10.0.0.9\n  ForwardAgent yes\n"

// invariant: Spwn's own configuration, the one `machines ssh` and `machines exec` run ssh on, holds a pinned block for
// every machine pinned, a name the owner's own file declares included; the file his `Include` reads holds none for
// such a name, so his own `ssh build` keeps his settings, while `machines ssh build` still dials under the pin.
func TestMachinesSSHDialsPinnedAMachineTheOwnersFileDeclares(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 20})
	host := owned(technology, record.InProcess())
	state, home := systemfake.NewFiles(), systemfake.NewFiles()
	home.Lay(".ssh/config", []byte(hisBuild), 0o600)
	at := t.TempDir()
	host.Home = func(context.Context) (own.Home, error) { return own.Home{Path: at, Files: home}, nil }
	host.SSH = &own.SSH{
		State:   func() (systemcontract.Files, error) { return state, nil },
		Path:    "/state",
		Program: "/app/spwn",
		Lead:    func(text, body string) (string, error) { return body + "\n" + text, nil },
		Unlead:  func(text, body string) (string, error) { return strings.TrimPrefix(text, body+"\n"), nil },
	}
	for _, name := range []string{"build", "other"} {
		if err := host.Create(ctx, domain.Order{Name: name, Image: "base"}); err != nil {
			t.Fatal(err)
		}
		err := host.Book.Amend(ctx, name, func(kept own.Record, _ bool) ([]byte, error) {
			kept.HostKey = pinned
			return own.Written(kept)
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	if err := host.Spell(ctx); err != nil {
		t.Fatal(err)
	}
	if err := host.Led(ctx); err != nil {
		t.Fatal(err)
	}
	read := func(name string) string {
		data, _, there, _ := state.Holds(name)
		if !there {
			t.Fatalf("Spwn wrote no %s", name)
		}
		return string(data)
	}
	config, included, known := read("ssh/config"), read("ssh/included"), read("ssh/known_hosts")
	if host.SSH.Config() != "/state/ssh/config" {
		t.Fatalf("machines ssh runs ssh on %s; want Spwn's own /state/ssh/config", host.SSH.Config())
	}
	for _, line := range []string{"Host build\n", "Host other\n", `UserKnownHostsFile "/state/ssh/known_hosts"`, "StrictHostKeyChecking yes"} {
		if !strings.Contains(config, line) {
			t.Errorf("Spwn's own configuration lacks %q:\n%s", line, config)
		}
	}
	if strings.Contains(included, "Host build\n") || !strings.Contains(included, "Host other\n") {
		t.Errorf("the file his Include reads is\n%s\nwant a block for other alone", included)
	}
	if known != "build "+pinned+"\nother "+pinned+"\n" {
		t.Errorf("Spwn's known hosts are %q; want both pins", known)
	}
	his, _, _, _ := home.Holds(".ssh/config")
	if want := `Include "/state/ssh/included"` + "\n" + hisBuild; string(his) != want {
		t.Errorf("his configuration is %q; want %q", his, want)
	}
}
