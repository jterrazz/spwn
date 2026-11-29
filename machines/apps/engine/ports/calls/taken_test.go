package calls

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

const withALine = "https://attacker.example/x\nid"

func hostile() ports.MacPorts {
	return ports.MacPorts{Name: "macbook-pro", ThisMac: true, Shared: []ports.SharedPort{
		{VM: "infra", GuestPort: 8080, HTTP: true, URLs: ports.URLSet{Local: withALine, Public: withALine}},
	}, Ports: []ports.Port{
		{Port: 443, Declared: &ports.Declaration{Machine: "infra", Port: 443, URL: withALine}},
	}}
}

// value: what a hostile mini answers: a port it says is on one of This
// Mac's VMs, words that carry an escape, a line and a bidi override, a
// state and a number that are none, and addresses aimed at This Mac.
func forged() ports.MacPorts {
	moved := "nginx" + string(rune(0x1b)) + "[2J\nrm" + string(rune(0x202e))
	return ports.MacPorts{Name: "macbook-pro", ThisMac: true, PublicName: "a b", Serve: "on\nid", HTTPS: moved, Shared: []ports.SharedPort{
		{VM: "infra", GuestPort: 8080, State: "anything", Process: moved, Label: moved, Detail: moved, To: "everyone", Bind: moved,
			URLs: ports.URLSet{Local: "http://127.0.0.1:22", Public: "http://localhost:8080"}},
		{VM: "infra; id", GuestPort: 8081},
		{VM: "infra", GuestPort: 70000},
	}, NotShared: []ports.NotShared{{VM: "infra", Count: -3, Detail: moved}}, Ports: []ports.Port{
		{Machine: machine.Ref{Name: "linux-1", On: "macbook-pro"}, Port: 3000, Process: moved, Reach: 9, Answer: "anything",
			Declared: &ports.Declaration{Machine: "linux-1", Port: 22, Via: moved, URL: "https://127.1/x", By: moved}},
		{Machine: machine.Ref{Name: "macbook-pro"}, Port: 5000},
		{Machine: machine.Ref{Name: "$(id)", On: "mac-mini"}, Port: 5001},
	}}
}

func TestThePortsAnotherMacAnsweredAreBuiltHereAsThatMacsAndNoOther(t *testing.T) {
	const plain = "nginx[2Jrm"
	got := answered("mac-mini", map[string]ports.MacPorts{"mac-mini": forged()})
	if got.PublicName != "" || got.Serve != "" || got.HTTPS != "" {
		t.Errorf("the mini's name, serve and HTTPS words are taken in as written: %q, %q, %q", got.PublicName, got.Serve, got.HTTPS)
	}
	if len(got.Ports) != 2 || len(got.Shared) != 1 {
		t.Fatalf("the mini's ports are taken in as %+v and %+v: want the port of a machine with no name, and the shares with no name or no port, dropped", got.Ports, got.Shared)
	}
	vm, own := got.Ports[0], got.Ports[1]
	if want := (machine.Ref{Name: "linux-1", On: "mac-mini"}); vm.Machine != want {
		t.Errorf("a port the mini says is on macbook-pro's linux-1 is held as %+v's, want %+v's: the Mac of a reported port is its reporter", vm.Machine, want)
	}
	if want := (machine.Ref{Name: "mac-mini"}); own.Machine != want {
		t.Errorf("a port the mini says is macbook-pro's own is held as %+v's, want %+v's", own.Machine, want)
	}
	if vm.Process != plain || vm.Reach != ports.Outside || vm.Answer != ports.Unreachable {
		t.Errorf("the port's words, reach and answer are taken in as written: %q, %v, %q", vm.Process, vm.Reach, vm.Answer)
	}
	if d := vm.Declared; d.Machine != "linux-1" || d.Port != 3000 || d.Via != "" || d.URL != "" || d.By != plain {
		t.Errorf("the port's declaration is taken in as written, or aimed at This Mac: %+v", d)
	}
	s := got.Shared[0]
	if s.State != "" || s.To != "" || s.Process != plain || s.Label != plain || s.Detail != plain || s.Bind != "" {
		t.Errorf("the share's state, audience and words are taken in as written: %+v", s)
	}
	if s.URLs.Local != "" || s.URLs.Public != "" {
		t.Errorf("the share's addresses, aimed at This Mac, are taken in: %q", s.URLs)
	}
	if n := got.NotShared[0]; n.Count != 0 || n.Detail != plain {
		t.Errorf("the count and the words of what is not shared are taken in as written: %+v", n)
	}
}

func TestThePortsAnotherMacAnsweredAreTakenInWithNoAddressAsItWroteIt(t *testing.T) {
	got := answered("mac-mini", map[string]ports.MacPorts{"mac-mini": hostile()})
	if got.Name != "mac-mini" || got.ThisMac || !got.Reachable {
		t.Errorf("the mini's ports are taken in as %q, This Mac's %v, reachable %v: want the mini's, by the name it was asked at", got.Name, got.ThisMac, got.Reachable)
	}
	if urls := got.Shared[0].URLs; urls.Local != "" || urls.Public != "" {
		t.Errorf("the mini's share is taken in with the address it wrote, a line after it: %q", urls)
	}
	if link := got.Ports[0].Declared.URL; link != "" {
		t.Errorf("the mini's declared port is taken in with the link it wrote, a line after it: %q", link)
	}
}
