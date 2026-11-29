package ports

import (
	"cmp"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/verdict"
)

const (
	withALine  = "https://attacker.example/x\nid"
	plainShare = "https://mac-mini.tail1234.ts.net:40001"
)

// value: the mini's ports as a hostile mini writes them: it says they are
// This Mac's, one share and one declared port carry an address with a line
// after it, and one share a plain one beside one of This Mac's own.
func armedPorts() MacPorts {
	infra := machine.Ref{Name: "infra", On: "mac-mini"}
	return MacPorts{Name: "mac-mini", ThisMac: true, Shared: []SharedPort{
		{VM: "infra", GuestPort: 8080, HTTP: true, URLs: URLSet{Local: withALine, Public: withALine}},
		{VM: "infra", GuestPort: 8081, HTTP: true, URLs: URLSet{Local: "http://127.0.0.1:40001", Public: plainShare}},
	}, Ports: []Port{
		{Machine: infra, Port: 443, Declared: &Declaration{Machine: "infra", Port: 443, URL: withALine}},
		{Machine: infra, Port: 444, Declared: &Declaration{Machine: "infra", Port: 444, URL: "https://example.com"}},
		{Machine: infra, Port: 5432},
	}}
}

func TestReportedPortsHoldNoAddressAsAnotherMacWroteIt(t *testing.T) {
	before := armedPorts()
	got := before.Reported("mac-mini")
	if got.ThisMac {
		t.Error("ports the mini reported are held as This Mac's, as the mini said")
	}
	if urls := got.Shared[0].URLs; urls.Local != "" || urls.Public != "" {
		t.Errorf("a share whose addresses carry a line keeps them: %q", urls)
	}
	if urls := got.Shared[1].URLs; urls.Local != "" || urls.Public != plainShare {
		t.Errorf("a share keeps the address of This Mac's own, or lost its plain one: %q", urls)
	}
	if link := got.Ports[0].Declared.URL; link != "" {
		t.Errorf("a declared port whose link carries a line keeps it: %q", link)
	}
	if d := got.Ports[1].Declared; d.URL != "https://example.com" || d.Machine != "infra" || d.Port != 444 {
		t.Errorf("a declared port whose link is plain lost it, or what it declares: %+v", d)
	}
	if got.Ports[2].Declared != nil || len(got.Ports) != 3 || len(got.Shared) != 2 {
		t.Errorf("reporting ports moved what they list: %+v", got)
	}
	if !reflect.DeepEqual(before, armedPorts()) {
		t.Errorf("reporting ports moved the ones they were made from: %+v", before)
	}
	if again := got.Reported("mac-mini"); !reflect.DeepEqual(again, got) {
		t.Errorf("ports reported twice are not the ones reported once:\n  %+v\n  %+v", again, got)
	}
}

func TestAListingAnotherComputerAnsweredIsItsOwnPortsAlone(t *testing.T) {
	third := armedPorts()
	third.ThisMac = false
	got := Listing{AllMachines: AllMachines{Macs: []MacPorts{third, armedPorts(), armedPorts()}}}.Reported("mac-mini")
	if len(got.AllMachines.Macs) != 1 {
		t.Fatalf("a listing the mini answered holds %d Macs, want the one it calls its own", len(got.AllMachines.Macs))
	}
	if m := got.AllMachines.Macs[0]; m.Name != "mac-mini" || m.ThisMac || m.Shared[0].URLs.Public != "" || m.Ports[0].Declared.URL != "" {
		t.Errorf("the Mac of a listing another computer answered is kept as it wrote it: %+v", m)
	}
	if none := (Listing{AllMachines: AllMachines{Macs: []MacPorts{third}}}).Reported("mac-mini"); none.AllMachines.Macs == nil || len(none.AllMachines.Macs) != 0 {
		t.Errorf("a listing that is all hearsay holds %+v, want no Mac", none.AllMachines.Macs)
	}
}

// value: a word each kind of field holds when its builder keeps it: a
// state of its enum, an address that builds, the letters of a bind.
func fill(t *testing.T, v reflect.Value, at string) {
	t.Helper()
	words := map[string]string{
		"MacPorts.Serve": ServeOn, "MacPorts.HTTPS": HTTPSPort, "AllMachines.Schema": ReservationsSchema,
		"URLSet.Local": "http://x", "URLSet.Public": "https://x", "Declaration.URL": "https://x",
		"SharedPort.Bind": "1", "Listener.Bind": "1", "Port.Binds": "1", "Status.IP": "1",
	}
	switch one := v.Addr().Interface().(type) {
	case *time.Time:
		*one = time.Unix(1, 0).UTC()
		return
	case *Phase:
		*one = PhaseShared
		return
	case *catalog.Audience:
		*one = catalog.AudiencePublic
		return
	case *Placement:
		*one = Bridged
		return
	case *Answer:
		*one = Starting
		return
	case *catalog.State:
		*one = catalog.StateOK
		return
	case *verdict.Tone:
		*one = verdict.Warn
		return
	}
	switch v.Kind() {
	case reflect.String:
		v.SetString(cmp.Or(words[at], "x"))
	case reflect.Bool:
		v.SetBool(true)
	case reflect.Int:
		v.SetInt(1)
	case reflect.Slice:
		v.Set(reflect.MakeSlice(v.Type(), 1, 1))
		fill(t, v.Index(0), at)
	case reflect.Pointer:
		v.Set(reflect.New(v.Type().Elem()))
		fill(t, v.Elem(), at)
	case reflect.Struct:
		for i := range v.NumField() {
			fill(t, v.Field(i), v.Type().Name()+"."+v.Type().Field(i).Name)
		}
	default:
		t.Fatalf("%s is of a kind this story cannot fill (%s): say how a report holds it", at, v.Kind())
	}
}

func held(v reflect.Value, at string, seen func(at string, held bool)) {
	switch {
	case v.Kind() == reflect.Struct && v.Type() != reflect.TypeFor[time.Time]():
		for i := range v.NumField() {
			held(v.Field(i), v.Type().Name()+"."+v.Type().Field(i).Name, seen)
		}
	case v.Kind() == reflect.Slice && v.Len() > 0:
		held(v.Index(0), at, seen)
	case v.Kind() == reflect.Pointer && !v.IsNil():
		held(v.Elem(), at, seen)
	default:
		seen(at, !v.IsZero())
	}
}

func TestReportedPortsAreBuiltFromNamedFieldsSoAFieldAnyOfTheirTypesGainsIsAbsentUntilNamed(t *testing.T) {
	// value: the fields reported ports never carry, by the type that holds them.
	unreported := []string{"MacPorts.ThisMac", "EngineInfo.Installed", "VMRights.By", "Status.CLI", "Status.Peers", "Status.Serve"}
	var whole Listing
	fill(t, reflect.ValueOf(&whole).Elem(), "Listing")
	got := whole.Reported("mac-mini")
	m, was := got.AllMachines.Macs[0], whole.AllMachines.Macs[0]
	if m.Name != "mac-mini" || m.Ports[0].Machine != (machine.Ref{Name: "x", On: "mac-mini"}) || m.Listening[0].Ref.On != "mac-mini" || m.Ports[0].Declared.Machine != "x" {
		t.Errorf("reported ports say whose they are as %q, %+v and %+v: want their taker's word for the Mac, never their own", m.Name, m.Ports[0].Machine, m.Listening[0].Ref)
	}
	if &m.Shared[0] == &was.Shared[0] || &m.Ports[0] == &was.Ports[0] || &m.Ports[0].Binds[0] == &was.Ports[0].Binds[0] || m.Ports[0].Declared == was.Ports[0].Declared ||
		m.Ports[0].Verified == was.Ports[0].Verified || m.Range == was.Range || m.Shared[0].LastSeenAt == was.Shared[0].LastSeenAt || &m.Listening[0].Listening[0] == &was.Listening[0].Listening[0] ||
		&m.Rights[0] == &was.Rights[0] || &m.NotShared[0] == &was.NotShared[0] || &m.Quiet[0] == &was.Quiet[0] {
		t.Error("reported ports hand on a list or a pointer of the ports they were made from, as it came and unbuilt")
	}
	var fields []string
	held(reflect.ValueOf(got), "Listing", func(at string, kept bool) {
		fields = append(fields, at)
		switch never := slices.Contains(unreported, at); {
		case never && kept:
			t.Errorf("reported ports carry %s, which a report never does", at)
		case !never && !kept:
			t.Errorf("%s is neither named by the builders of reported ports nor among the fields they never carry: decide which, in ports.MacPorts.Reported and ADR-121", at)
		}
	})
	for _, at := range append([]string{"Port.Answer", "Port.Binds", "Listener.Process", "Verified.Missing", "Declaration.By", "Range.MaxPerVM", "Status.DNSName", "Verdict.Line", "Quiet.Count", "NotShared.Detail", "VMRights.Line", "SharedPort.ReservedAt", "URLSet.Local", "Ref.On", "EngineInfo.Version"}, unreported...) {
		if !slices.Contains(fields, at) {
			t.Errorf("the story never looked at %s: a type of the ports is out of its reach", at)
		}
	}
}

func TestEachKindOfFieldOfReportedPortsIsHeldAsItsKind(t *testing.T) {
	moved := "pg" + string(rune(0x1b)) + "[2J\nx" + bidiOverride
	infra := machine.Ref{Name: "infra", On: "anywhere"}
	got := MacPorts{
		PublicName: "a b", Serve: "ON", HTTPS: moved, MacQuiet: -1, Engine: EngineInfo{Running: true, Version: "1.2.3 x", Installed: true},
		Range: &Range{Low: -1, High: 70000, Reserved: -2, Free: 3, MaxPerVM: -4},
		Shared: []SharedPort{
			{VM: "infra", GuestPort: 80, Reserved: 70000, State: "x", To: "x", Profile: "a b", Label: moved, Process: moved, Detail: moved, Bind: "0.0.0.0;id"},
			{VM: "infra", GuestPort: 0},
			{VM: "-infra", GuestPort: 80},
		},
		Rights:    []VMRights{{VM: "infra", Line: moved, By: "/Users/x/Machinefile"}, {VM: "in fra"}},
		Quiet:     []Quiet{{VM: "infra", Count: -1}, {VM: ""}},
		Listening: []Machine{{Ref: infra, At: "x", Answer: "x", Listening: []Listener{{Port: 80, Bind: "[::]", Process: moved, PID: -1}, {Port: -80}}}, {Ref: machine.Ref{Name: "a b", On: "mac-mini"}}},
		Ports: []Port{
			{Machine: infra, Port: 80, PID: -5, Binds: []string{"127.0.0.1", "x y", "*"}, Reach: -1, Verified: &Verified{Seen: true, Missing: moved}},
			{Machine: infra, Port: 65536},
		},
	}.Reported("mac-mini")
	const plain = "pg[2Jx"
	if got.PublicName != "" || got.Serve != "" || got.HTTPS != "" || got.MacQuiet != 0 || got.Engine != (EngineInfo{Running: true}) || *got.Range != (Range{Free: 3}) {
		t.Errorf("the Mac's own words and numbers are held as written: %+v, range %+v", got, *got.Range)
	}
	if len(got.Shared) != 1 || len(got.Rights) != 1 || len(got.Quiet) != 1 || len(got.Listening) != 1 || len(got.Ports) != 1 || len(got.Listening[0].Listening) != 1 {
		t.Fatalf("a row with no machine or no port is held: %+v", got)
	}
	if s := got.Shared[0]; s.Reserved != 0 || s.State != "" || s.To != "" || s.Profile != "" || s.Label != plain || s.Process != plain || s.Detail != plain || s.Bind != "" {
		t.Errorf("a share is held as written: %+v", s)
	}
	if r := got.Rights[0]; r.Line != plain || r.By != "" {
		t.Errorf("a VM's rights are held as written, the file that sets them with them: %+v", r)
	}
	if l := got.Listening[0]; l.Ref != (machine.Ref{Name: "infra", On: "mac-mini"}) || l.At != "" || l.Answer != Unreachable || l.Listening[0] != (Listener{Port: 80, Bind: "[::]", Process: plain}) {
		t.Errorf("what a machine listens on is held as written: %+v", l)
	}
	if p := got.Ports[0]; p.PID != 0 || !slices.Equal(p.Binds, []string{"127.0.0.1", "*"}) || p.Reach != Outside || *p.Verified != (Verified{Seen: true, Missing: plain}) || got.Quiet[0].Count != 0 {
		t.Errorf("a port is held as written: %+v", p)
	}
}
