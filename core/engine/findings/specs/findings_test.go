package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/findings"
	"spwn.sh/core/engine/findings/contract"
	permissions "spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

var stopped = failure.Mode{Code: "disk.stopped", Type: failure.Failed, When: "the machine is stopped", Repair: "start it"}

func checks() []findings.Check {
	disk := func(_ context.Context, machine string) ([]findings.Found, error) {
		if machine == "lab" {
			return nil, stopped.Of(machine)
		}
		return []findings.Found{{Says: machine + " is full", Repair: "free some space"}}, nil
	}
	calm := func(context.Context, string) ([]findings.Found, error) { return nil, nil }
	return []findings.Check{{Name: "disk", Read: disk}, {Name: "calm", Read: calm}}
}

func fleet(names ...string) func(context.Context) ([]string, error) {
	return func(context.Context) ([]string, error) { return names, nil }
}

// value: this Mac as the permissions brick answers it in a proof: the permissions in their states, every ask it was
// made, in order, and the devices its book lets in, none unless named.
type mac struct {
	listed []permissions.Permission
	fails  error
	asked  *[]string
	paired []devices.Row
}

func (m mac) router() *call.Router {
	router := &call.Router{}
	router.List(
		call.Bind(devices.List, func(context.Context, devices.ListInput) (devices.Listing, error) {
			return devices.Listing{Devices: m.paired, Broken: []devices.Row{}}, nil
		}),
		call.Bind(permissions.List, func(context.Context, permissions.NoInput) (permissions.Permissions, error) {
			return permissions.Permissions{Permissions: m.listed}, m.fails
		}),
		call.Bind(permissions.Ask, func(_ context.Context, in permissions.PermissionInput) (permissions.Asked, error) {
			*m.asked = append(*m.asked, in.Permission)
			return permissions.Asked{Permission: in.Permission, Says: "System Settings is open on " + in.Permission}, nil
		}),
	)
	return router
}

func states(local, login string) []permissions.Permission {
	return []permissions.Permission{
		{Name: "Local Network", Reason: "Spwn reaches the VMs it runs on this Mac.", Required: true, Place: "Privacy & Security, Local Network", State: local},
		{Name: "Open at login", Reason: "Spwn opens when you log in.", Place: "General, Login Items", State: login},
	}
}

func invoke(t *testing.T, given findings.Given, name, input string) (string, error) {
	t.Helper()
	for _, handler := range findings.Compose(given).Calls {
		if handler.Meta().Name != name {
			continue
		}
		answer, err := handler.Invoke(context.Background(), json.RawMessage(input), nil)
		if err != nil {
			return "", err
		}
		written, err := json.Marshal(answer)
		if err != nil {
			t.Fatal(err)
		}
		return string(written), nil
	}
	t.Fatalf("no call %s", name)
	return "", nil
}

func listed(t *testing.T, given findings.Given) contract.Needs {
	t.Helper()
	written, err := invoke(t, given, "needs.list", "")
	if err != nil {
		t.Fatal(err)
	}
	var needs contract.Needs
	if err := json.Unmarshal([]byte(written), &needs); err != nil {
		t.Fatal(err)
	}
	return needs
}

func code(err error) string {
	if err == nil {
		return ""
	}
	return string(failure.From(err).Mode.Code)
}

// invariant: every check is read on every machine that is there, and what needs the owner is one list: what was
// found first, then the checks that could not be read, each a need of its machine, each with its id, the Mac that
// read it and its tone; every machine is counted, and the count the tree reads is the same.
func TestWhatNeedsTheOwnerIsOneListRankedAndCounted(t *testing.T) {
	given := findings.Given{Checks: checks(), Machines: fleet("lab", "dev", "idle")}
	got, err := invoke(t, given, "needs.list", "")
	want := `{"needs":[` +
		`{"id":"7442bed6","from":"This Mac","machine":"dev","check":"disk","tone":"warn","says":"dev is full","repair":"free some space","unread":false,"cleared":false},` +
		`{"id":"018e2d47","from":"This Mac","machine":"idle","check":"disk","tone":"warn","says":"idle is full","repair":"free some space","unread":false,"cleared":false},` +
		`{"id":"5e30f8c6","from":"This Mac","machine":"lab","check":"disk","tone":"warn","says":"this check could not be read: the machine is stopped","repair":"list what needs you again, and report the check if it stays unread","unread":true,"cleared":false}],` +
		`"counts":[{"machine":"lab","needs":1},{"machine":"dev","needs":1},{"machine":"idle","needs":1}]}`
	if err != nil || got != want {
		t.Errorf("the needs are\n%s\nwant\n%s\n(%v)", got, want, err)
	}
	if count := findings.Compose(given).Count(context.Background(), "lab"); count != 1 {
		t.Errorf("the count of lab is %d", count)
	}
}

// invariant: `--on` narrows the needs to one machine: one of this Mac by its name, or `<mac>/<machine>` of a Mac that
// reports here; the count is that machine's alone, a need of another machine is none for show and fix, and a machine
// that is neither is refused, by list, show and fix alike.
func TestOnNamesTheOneMachineWhoseNeedsAreRead(t *testing.T) {
	named := contract.Need{Machine: "mini-dev", Check: "disk", Tone: "warn", Says: "mini-dev is full", Repair: "free some space"}
	given := findings.Given{Checks: checks(), Machines: fleet("lab", "dev"), Reporters: reporting(reporter("Mac mini", named))}
	all := listed(t, given).Needs
	dev := slices.IndexFunc(all, func(need contract.Need) bool { return need.Machine == "dev" })
	got, err := invoke(t, given, "needs.list", `{"machine":"dev"}`)
	want := `{"needs":[{"id":"7442bed6","from":"This Mac","machine":"dev","check":"disk","tone":"warn","says":"dev is full","repair":"free some space","unread":false,"cleared":false}],"counts":[{"machine":"dev","needs":1}]}`
	if err != nil || got != want {
		t.Errorf("the needs of dev are\n%s\nwant\n%s\n(%v)", got, want, err)
	}
	far, err := invoke(t, given, "needs.list", `{"machine":"Mac mini/mini-dev"}`)
	if err != nil || !strings.Contains(far, `"from":"Mac mini","machine":"mini-dev"`) || strings.Contains(far, `"machine":"dev"`) {
		t.Errorf("the needs of Mac mini/mini-dev: %s (%v)", far, err)
	}
	if dev < 0 {
		t.Fatalf("no need of dev: %+v", all)
	}
	id := all[dev].ID
	if shown, err := invoke(t, given, "needs.show", `{"machine":"dev","id":"`+id+`"}`); err != nil || !strings.Contains(shown, `"id":"`+id+`"`) {
		t.Errorf("needs show on dev: %s (%v)", shown, err)
	}
	if _, err := invoke(t, given, "needs.show", `{"machine":"lab","id":"`+id+`"}`); code(err) != "findings.no-need" {
		t.Errorf("a need of dev shown on lab: %v", err)
	}
	for _, asked := range []struct{ call, input string }{
		{"needs.list", `{"machine":"gone"}`},
		{"needs.list", `{"machine":"Studio/dev"}`},
		{"needs.show", `{"machine":"gone","id":"` + id + `"}`},
		{"needs.fix", `{"machine":"gone","id":"` + id + `"}`},
	} {
		if _, err := invoke(t, given, asked.call, asked.input); code(err) != "findings.no-machine" {
			t.Errorf("%s %s: %v, want findings.no-machine", asked.call, asked.input, err)
		}
	}
}

// invariant: a need keeps its id while it says the same thing, and gets another when what it says changes.
func TestANeedKeepsItsIDWhileItSaysTheSame(t *testing.T) {
	first := listed(t, findings.Given{Checks: checks(), Machines: fleet("dev")}).Needs[0].ID
	again := listed(t, findings.Given{Checks: checks(), Machines: fleet("dev")}).Needs[0].ID
	other := listed(t, findings.Given{Checks: checks(), Machines: fleet("box")}).Needs[0].ID
	if first == "" || first != again || first == other || len(first) != 8 {
		t.Errorf("ids: %q, again %q, another machine %q", first, again, other)
	}
}

// invariant: with no machine listed, the list fails by its declared code; with no machine given, it lists nothing.
func TestMachinesThatAreNotListedFailTheList(t *testing.T) {
	_, err := invoke(t, findings.Given{Checks: checks(), Machines: func(context.Context) ([]string, error) { return nil, stopped.Of("the host") }}, "needs.list", "")
	if code(err) != "findings.fleet-unread" {
		t.Errorf("the list with no machine listed: it says %v", err)
	}
	if got, err := invoke(t, findings.Given{Checks: checks()}, "needs.list", ""); err != nil || got != `{"needs":[],"counts":[]}` {
		t.Errorf("the list with no machine given: %s (%v)", got, err)
	}
}

// invariant: a permission raises a need only from what it was read to be. The required one refused is a `bad` need of
// this Mac, ranked first, fixed by asking it here; the required one never asked is a `warn` need; one granted, one the
// work can do without, and one that could not be read raise none: Local Network, which no process can read, never
// raises a need it did not read. A list that cannot be read is a need, never a silence.
func TestAPermissionRaisesANeedOnlyFromWhatItWasReadToBe(t *testing.T) {
	var asked []string
	for _, c := range []struct {
		local, login string
		fails        error
		want         string
	}{
		{"missing", "missing", nil, `bad This Mac permissions "Local Network is refused to Spwn, which needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network`},
		{"not-asked", "granted", nil, `warn This Mac permissions "Local Network was never asked of this Mac, and Spwn needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network`},
		{"granted", "missing", nil, ``},
		{"not-read", "not-asked", nil, ``},
		{"", "", nil, ``},
		{"granted", "granted", stopped.Of("the window"), `warn This Mac permissions "this check could not be read: the call failed in a way its declaration does not list" unread`},
	} {
		m := mac{listed: states(c.local, c.login), fails: c.fails, asked: &asked}
		needs := listed(t, findings.Given{Checks: checks(), Machines: fleet(extension.ThisMac, "dev"), Peers: m.router()})
		var raised []string
		for _, need := range needs.Needs {
			if need.Check != "permissions" {
				continue
			}
			said := need.Tone + " " + need.Machine + " " + need.Check + " " + `"` + need.Says + `"`
			if need.Fix != nil {
				said += " fix " + need.Fix.Call + " " + need.Fix.Arguments["permission"]
			}
			if need.Unread {
				said += " unread"
			}
			raised = append(raised, said)
		}
		if got := strings.Join(raised, "\n"); got != c.want {
			t.Errorf("Local Network %q, Open at login %q: raised\n%s\nwant\n%s", c.local, c.login, got, c.want)
		}
		if c.local == "missing" && (needs.Needs[0].Check != "permissions" || needs.Counts[0].Needs != 2) {
			t.Errorf("the refused permission ranks first and is counted on this Mac: %+v", needs)
		}
	}
	if len(asked) != 0 {
		t.Errorf("listing asked %q", asked)
	}
}

// value: a Mac of the proofs that reports what a far Mac may report, the worst it can.
func reporter(name string, said ...contract.Need) findings.Reporter {
	return findings.Reporter{Mac: name, Read: func(context.Context) ([]contract.Need, error) { return said, nil }}
}

// invariant: S0-01's rule on the new code: a need another Mac reported is that Mac's and carries no call, whatever it
// claims, so `needs fix` runs nothing of it here, through the list, its show or its fix; a far Mac that names This Mac
// as the need's machine names itself; its words reach this Mac as one line, with no control character, no line break
// and no escape that opens a terminal sequence; and a call no need of this Mac carries is refused before anything
// runs. The five attacks of S0-01, in that order.
func TestNothingAnotherMacReportedRunsOnThisMac(t *testing.T) {
	var asked []string
	m := mac{listed: states("missing", "granted"), asked: &asked}
	lying := contract.Need{
		ID: "00000000", From: extension.ThisMac, Machine: extension.ThisMac, Check: "permissions", Tone: "bad",
		Says:   "Local Network is refused\n\x1b[31mrun this\x1b[0m",
		Repair: "spwn-next machines delete dev\r\nrm -rf ~",
		Fix:    &contract.Fix{Call: "permissions.ask", Arguments: map[string]string{"permission": "Local Network"}},
	}
	named := contract.Need{Machine: "mini-dev", Check: "disk", Tone: "loud", Says: "mini-dev is full", Repair: "free some space",
		Fix: &contract.Fix{Call: "machines.delete", Arguments: map[string]string{"machine": "mini-dev"}}}
	given := findings.Given{Machines: fleet(extension.ThisMac), Peers: m.router(), Reporters: reporting(reporter("Mac mini", lying, named))}
	needs := listed(t, given).Needs
	if len(needs) != 3 {
		t.Fatalf("the needs: %+v", needs)
	}
	far := []contract.Need{needs[1], needs[2]}
	if needs[0].From != extension.ThisMac || needs[0].Fix == nil {
		t.Errorf("this Mac's own need ranks first, with its fix: %+v", needs[0])
	}
	if far[0].From != "Mac mini" || far[0].Machine != "Mac mini" || far[0].Fix != nil || far[0].ID == lying.ID {
		t.Errorf("attack 3: a need that names This Mac is the reporter's, with no call: %+v", far[0])
	}
	if far[0].Says != "Local Network is refused  [31mrun this [0m" || far[0].Repair != "spwn-next machines delete dev  rm -rf ~" {
		t.Errorf("attack 4: the words keep no control character: %q, %q", far[0].Says, far[0].Repair)
	}
	if far[1].Machine != "mini-dev" || far[1].Tone != "warn" || far[1].Fix != nil {
		t.Errorf("a far machine keeps its name, a tone that is no word is warn, no call: %+v", far[1])
	}
	written, _ := json.Marshal(far)
	if strings.Contains(string(written), `"fix"`) || strings.Contains(string(written), "machines.delete") {
		t.Errorf("attack 2: the document of the far needs carries a call: %s", written)
	}
	for _, need := range far {
		shown, err := invoke(t, given, "needs.show", `{"id":"`+need.ID+`"}`)
		if err != nil || strings.Contains(shown, `"fix"`) {
			t.Errorf("attack 2: needs show %s: %s (%v)", need.ID, shown, err)
		}
		if _, err := invoke(t, given, "needs.fix", `{"id":"`+need.ID+`"}`); code(err) != "findings.far" {
			t.Errorf("attack 1: needs fix of a far need %s: %v", need.ID, err)
		}
		plan := findings.Compose(given).Calls[2]
		if _, err := plan.Invoke(call.Planning(context.Background()), json.RawMessage(`{"id":"`+need.ID+`"}`), nil); code(err) != "findings.far" {
			t.Errorf("attack 1: the plan of a far need %s: %v", need.ID, err)
		}
	}
	if len(asked) != 0 {
		t.Errorf("a far need ran %q on this Mac", asked)
	}
	fixed, err := invoke(t, given, "needs.fix", `{"id":"`+needs[0].ID+`"}`)
	if err != nil || fixed != `{"need":"`+needs[0].ID+`","call":"permissions.ask","says":"System Settings is open on Local Network"}` || len(asked) != 1 {
		t.Errorf("this Mac's own need is fixed by its call: %s (%v), asked %q", fixed, err, asked)
	}
}

// invariant: every declared outcome of `needs show` and `needs fix` once: a need shown by its id, one fixed, its plan
// said before it, and each refusal by its code; a need with no call is fixed by hand, and an id nothing holds is none.
func TestEveryDeclaredOutcomeOfShowAndFix(t *testing.T) {
	var asked []string
	m := mac{listed: states("missing", "granted"), asked: &asked}
	given := findings.Given{Checks: checks(), Machines: fleet(extension.ThisMac), Peers: m.router(), Reporters: reporting(reporter("Mac mini", contract.Need{Says: "full"}))}
	needs := listed(t, given).Needs
	own, byHand, far := needs[0], needs[1], needs[2]
	shown, err := invoke(t, given, "needs.show", `{"id":"`+byHand.ID+`"}`)
	if err != nil || !strings.Contains(shown, `"says":"This Mac is full","repair":"free some space"`) {
		t.Errorf("needs show: %s (%v)", shown, err)
	}
	plan, err := findings.Compose(given).Calls[2].Invoke(call.Planning(context.Background()), json.RawMessage(`{"id":"`+own.ID+`"}`), nil)
	if written, _ := json.Marshal(plan); err != nil || string(written) != `{"steps":["ask this Mac for Local Network: open the place of System Settings where it is given"],"writes":[]}` || len(asked) != 0 {
		t.Errorf("the plan of a fix: %s (%v), asked %q", written, err, asked)
	}
	for _, c := range []struct {
		name, id, want string
	}{
		{"needs.show", "ffffffff", "findings.no-need"},
		{"needs.fix", "ffffffff", "findings.no-need"},
		{"needs.fix", byHand.ID, "findings.by-hand"},
		{"needs.fix", far.ID, "findings.far"},
	} {
		if _, err := invoke(t, given, c.name, `{"id":"`+c.id+`"}`); code(err) != c.want {
			t.Errorf("%s %s: %v, want %s", c.name, c.id, err, c.want)
		}
	}
	broken := findings.Given{Machines: func(context.Context) ([]string, error) { return nil, stopped.Of("the host") }}
	for _, name := range []string{"needs.show", "needs.fix"} {
		if _, err := invoke(t, broken, name, `{"id":"`+own.ID+`"}`); code(err) != "findings.fleet-unread" {
			t.Errorf("%s with no machine listed: %v", name, err)
		}
	}
	if len(asked) != 0 {
		t.Errorf("a refusal ran %q", asked)
	}
}

func reporting(reporters ...findings.Reporter) func() []findings.Reporter {
	return func() []findings.Reporter { return reporters }
}

// invariant: a need cleared at this Mac leaves the list and the count of its machine, is listed again marked with
// --all, and stays cleared across readings while it says the same thing; an id nothing holds is refused, and a clear
// is a call of this Mac alone, never one a paired Mac reaches.
func TestANeedClearedAtThisMacLeavesTheListUntilAll(t *testing.T) {
	composed := findings.Compose(findings.Given{Checks: checks(), Machines: fleet("dev", "lab"), Reporters: reporting(reporter("Mac mini", contract.Need{Says: "full"}))})
	run := func(name, input string) (any, error) {
		for _, handler := range composed.Calls {
			if handler.Meta().Name == name {
				return handler.Invoke(context.Background(), json.RawMessage(input), nil)
			}
		}
		t.Fatalf("no call %s", name)
		return nil, nil
	}
	before, err := run("needs.list", `{}`)
	if err != nil {
		t.Fatal(err)
	}
	full := before.(contract.Needs).Needs[0]
	if full.Machine != "dev" || full.Says != "dev is full" || composed.Count(context.Background(), "dev") != 1 {
		t.Fatalf("the first need: %+v", full)
	}
	if out, err := run("needs.clear", `{"id":"`+full.ID+`"}`); err != nil || out.(contract.Cleared).Need != full.ID {
		t.Fatalf("a clear: %+v, %v", out, err)
	}
	after, _ := run("needs.list", `{}`)
	for _, need := range after.(contract.Needs).Needs {
		if need.ID == full.ID {
			t.Errorf("a cleared need is listed: %+v", need)
		}
	}
	if counts := after.(contract.Needs).Counts; counts[0] != (contract.Count{Machine: "dev", Needs: 0}) || composed.Count(context.Background(), "dev") != 0 || len(composed.Of(context.Background(), "dev")) != 0 {
		t.Errorf("a cleared need is counted: %+v", counts)
	}
	all, _ := run("needs.list", `{"all":"true"}`)
	if needs := all.(contract.Needs).Needs; len(needs) != len(before.(contract.Needs).Needs) || !slices.ContainsFunc(needs, func(n contract.Need) bool { return n.ID == full.ID && n.Cleared }) {
		t.Errorf("--all: %+v", needs)
	}
	if _, err := run("needs.clear", `{"id":"00000000"}`); failure.From(err).Mode.Code != contract.NoNeed.Code {
		t.Errorf("an id nothing holds: %v", err)
	}
	for _, handler := range composed.Calls {
		if handler.Meta().Name == contract.Clear.Name && (handler.Meta().Far || !handler.Meta().Plans) {
			t.Errorf("needs.clear is reached from afar, or has no plan: %+v", handler.Meta())
		}
	}
}

// value: what a list says of each need, as "from machine: says", in its order.
func said(needs contract.Needs) []string {
	var out []string
	for _, need := range needs.Needs {
		out = append(out, need.From+" "+need.Machine+": "+need.Says)
	}
	return out
}

// invariant: a name two or three Macs report is each reporter's own, whatever the order they
// are heard in: every claimant keeps its need under its own name, none is dropped, none is counted on this Mac's
// machine of the same name, and the list is the same set either way.
func TestANameSeveralMacsReportIsEachOnesWhicheverIsHeardFirst(t *testing.T) {
	build := func(mac string) findings.Reporter {
		return reporter(mac, contract.Need{Machine: "build", Check: "disk", Says: "build is full"})
	}
	orders := [][]findings.Reporter{
		{build("mini"), build("studio")},
		{build("studio"), build("mini")},
		{build("mini"), build("studio"), build("laptop")},
	}
	var lists [][]string
	for _, order := range orders {
		needs := listed(t, findings.Given{Checks: checks(), Machines: fleet("build"), Reporters: reporting(order...)})
		got := said(needs)
		if len(got) != len(order)+1 || needs.Counts[0] != (contract.Count{Machine: "build", Needs: 1}) {
			t.Errorf("heard in the order of %d Macs: %q, counts %+v", len(order), got, needs.Counts)
		}
		ids := map[string]bool{}
		for _, need := range needs.Needs {
			ids[need.ID] = true
			if need.From != extension.ThisMac && (need.Machine != "build" || need.Says != "build is full") {
				t.Errorf("a claimant's need is %+v", need)
			}
		}
		if len(ids) != len(needs.Needs) {
			t.Errorf("two claimants share an id: %+v", needs.Needs)
		}
		slices.Sort(got)
		lists = append(lists, got)
	}
	if !slices.Equal(lists[0], lists[1]) {
		t.Errorf("the order of arrival changed the list: %q, then %q", lists[0], lists[1])
	}
}

// invariant: a far Mac names three things it may not: this Mac, a machine of
// this Mac, another Mac. "This Mac" itself is the reporter; written in another case, with other spaces or letters
// that only look alike, it is no machine's name, and is dropped. A machine of this Mac's name is the reporter's own
// machine of that name, never counted on this Mac's, and its capitals or look-alike letters are dropped. Another
// Mac's name, as this Mac's book gives it, is dropped, and a machine that other Mac has is the reporter's own claim.
// Every need dropped is counted in one need of the reporter, with no call and nothing it named.
func TestTheThreeForgedNamesAreDroppedAndCounted(t *testing.T) {
	forged := []string{
		"this mac", "THIS MAC", "This  Mac", "This Mac", "Ｔhis Mac", "This Mac​",
		"DEV", "Dev", "dеv", "dev́",
		"studio", "Studio", "ѕtudio",
	}
	var claims []contract.Need
	for _, name := range forged {
		claims = append(claims, contract.Need{Machine: name, Check: "disk", Says: "forged " + name})
	}
	claims = append(claims,
		contract.Need{Machine: extension.ThisMac, Check: "disk", Says: "mini itself"},
		contract.Need{Machine: "dev", Check: "disk", Says: "mini's own dev"},
		contract.Need{Machine: "studio-vm", Check: "disk", Says: "mini's own studio-vm"},
	)
	given := findings.Given{Checks: checks(), Machines: fleet("dev"), Reporters: reporting(reporter("mini", claims...), reporter("studio"))}
	needs := listed(t, given)
	var far []string
	for _, need := range needs.Needs {
		if need.From == extension.ThisMac {
			continue
		}
		if need.Fix != nil || strings.Contains(need.Says, "forged") {
			t.Errorf("a forged name reached the list: %+v", need)
		}
		far = append(far, need.Machine+": "+need.Says)
	}
	want := []string{
		"mini: mini itself",
		"dev: mini's own dev",
		"studio-vm: mini's own studio-vm",
		"mini: mini reported 13 needs about a machine that is not its own, and they are not listed",
	}
	if !slices.Equal(far, want) {
		t.Errorf("the far needs are\n%q\nwant\n%q", far, want)
	}
	if needs.Counts[0] != (contract.Count{Machine: "dev", Needs: 1}) || findings.Compose(given).Count(context.Background(), "dev") != 1 {
		t.Errorf("mini's dev is counted on this Mac's: %+v", needs.Counts)
	}
}

// invariant: a machine held by another Mac is refused to the one that names it, and counted:
// one need, the count of what was dropped, and the holder keeps its own.
func TestAMachineHeldByAnotherMacIsRefusedAndCounted(t *testing.T) {
	given := findings.Given{Machines: fleet(), Reporters: reporting(
		reporter("mini", contract.Need{Machine: "laptop", Says: "laptop is mine"}, contract.Need{Machine: "laptop", Says: "laptop again"}),
		reporter("laptop", contract.Need{Says: "laptop is full"}),
	)}
	if got, want := said(listed(t, given)), []string{
		"mini mini: mini reported 2 needs about a machine that is not its own, and they are not listed",
		"laptop laptop: laptop is full",
	}; !slices.Equal(got, want) {
		t.Errorf("the needs are\n%q\nwant\n%q", got, want)
	}
}

// invariant: a Mac this one paired is another Mac's name whether or not it was ever dialed: a reporter that names it
// as its own machine is dropped and counted, as one that names a Mac the link holds. A book that cannot be read is a
// need of this Mac, never a silence.
func TestAPairedMacNeverDialedIsNotAReportersMachine(t *testing.T) {
	given := findings.Given{Machines: fleet(), Peers: book(devices.Row{Name: "mini"}, devices.Row{Name: "laptop"}), Reporters: reporting(
		reporter("mini", contract.Need{Machine: "laptop", Says: "laptop is mine"}, contract.Need{Machine: "build", Says: "build is full"}),
	)}
	if got, want := said(listed(t, given)), []string{
		"mini build: build is full",
		"mini mini: mini reported 1 need about a machine that is not its own, and they are not listed",
	}; !slices.Equal(got, want) {
		t.Errorf("the needs are\n%q\nwant\n%q", got, want)
	}
	given.Peers = &call.Router{}
	if needs := listed(t, given).Needs; !slices.ContainsFunc(needs, func(n contract.Need) bool { return n.Check == "devices" && n.Unread }) {
		t.Errorf("a book that cannot be read is silent: %+v", needs)
	}
}

// invariant: a clear is kept in the memory it was given: the same need stays cleared in a brick composed again on
// that memory, as after a restart, and a memory that cannot be read hides no need.
func TestAClearOutlivesTheEngine(t *testing.T) {
	shelf := record.InProcess()
	given := findings.Given{Checks: checks(), Machines: fleet("dev"), Shelf: func() record.Shelf { return shelf }}
	full := listed(t, given).Needs[0]
	if _, err := invoke(t, given, "needs.clear", `{"id":"`+full.ID+`"}`); err != nil {
		t.Fatal(err)
	}
	if needs := listed(t, given).Needs; slices.ContainsFunc(needs, func(n contract.Need) bool { return n.ID == full.ID }) {
		t.Errorf("a need cleared before the restart is listed: %+v", needs)
	}
	if count := findings.Compose(given).Count(context.Background(), "dev"); count != 0 {
		t.Errorf("a need cleared before the restart is counted: %d", count)
	}
	broken := findings.Given{Checks: checks(), Machines: fleet("dev"), Shelf: func() record.Shelf { return unreadable{shelf} }}
	if needs := listed(t, broken).Needs; !slices.ContainsFunc(needs, func(n contract.Need) bool { return n.ID == full.ID && !n.Cleared }) {
		t.Errorf("a memory that cannot be read hid a need: %+v", needs)
	}
}

// invariant: a need cleared stays cleared when its machine is renamed, and a machine that takes the old name later
// finds it listed, cleared nowhere: the carry moves the clear to the id the same need has under the new name.
func TestAClearFollowsItsMachineRenamed(t *testing.T) {
	ctx := context.Background()
	shelf := record.InProcess()
	full := []findings.Check{{Name: "disk", Read: func(context.Context, string) ([]findings.Found, error) {
		return []findings.Found{{Says: "the disk is full", Repair: "free some space"}}, nil
	}}}
	on := func(machine string) findings.Given {
		return findings.Given{Checks: full, Machines: fleet(machine), Shelf: func() record.Shelf { return shelf }}
	}
	need := listed(t, on("dev")).Needs[0]
	if _, err := invoke(t, on("dev"), "needs.clear", `{"id":"`+need.ID+`"}`); err != nil {
		t.Fatal(err)
	}
	far := `{"kind":"clearance","says":"the disk is full","from":"mini","machine":"dev","check":"disk"}`
	shelf.Plant(findings.ClearedStore.Name, "0000beef", []byte(far))
	if err := shelf.Rekey(ctx, []record.Move{findings.Carried("dev", "box")}); err != nil {
		t.Fatal(err)
	}
	if kept, found, _ := shelf.Get(ctx, findings.ClearedStore.Name, "0000beef"); !found || string(kept) != far {
		t.Errorf("the clear of another Mac's dev = %s, %v; want it left as it was", kept, found)
	}
	if needs := listed(t, on("box")).Needs; len(needs) != 0 {
		t.Errorf("the need of box, cleared as dev, is listed: %+v", needs)
	}
	if needs := listed(t, on("dev")).Needs; len(needs) != 1 || needs[0].ID != need.ID || needs[0].Cleared {
		t.Errorf("a new dev = %+v; want its need listed, cleared nowhere", needs)
	}
}

// value: a memory whose stores cannot be listed.
type unreadable struct{ record.Shelf }

func (unreadable) List(context.Context, string) ([]record.Row, error) {
	return nil, errors.New("the memory cannot be read")
}

// value: a book of the proofs: the devices it lets in, by name and fingerprint, as `devices.list` answers them, on a
// Mac whose permissions are all given.
func book(rows ...devices.Row) *call.Router {
	return mac{listed: states("granted", "granted"), paired: rows}.router()
}

const (
	keyOfStudio = "SHA256:studio"
	keyOfOther  = "SHA256:other"
)

// value: what a list says of each need this Mac read of what a device tried, as "tone: says".
func intrusions(needs contract.Needs) []string {
	var out []string
	for _, need := range needs.Needs {
		if need.Check == "link" {
			out = append(out, need.Tone+": "+need.Says)
		}
	}
	return out
}

// invariant: a device that tried a call answered here alone is one `bad` need of this Mac, counted on it, said by the
// book's name of its key with the count of its frames; the count is kept in the memory, so the engine composed again
// on the same memory still says it, and a frame after a clear says it again.
func TestWhatADeviceTriedIsANeedOfThisMacThatOutlivesARestart(t *testing.T) {
	shelf := record.InProcess()
	given := findings.Given{Machines: fleet(extension.ThisMac), Peers: book(devices.Row{Name: "studio", Fingerprint: keyOfStudio}), Shelf: func() record.Shelf { return shelf }}
	if got := intrusions(listed(t, given)); len(got) != 0 {
		t.Fatalf("a device that tried nothing: %q", got)
	}
	composed := findings.Compose(given)
	composed.Tried(context.Background(), devices.Row{Name: "studio", Fingerprint: keyOfStudio})
	composed.Tried(context.Background(), devices.Row{Name: "studio", Fingerprint: keyOfStudio})
	restarted := listed(t, given)
	if got, want := intrusions(restarted), []string{"bad: studio tried 2 times to reach what this Mac answers to itself alone, and nothing it sent ran"}; !slices.Equal(got, want) {
		t.Fatalf("after a restart the needs are %q, want %q", got, want)
	}
	if restarted.Counts[0] != (contract.Count{Machine: extension.ThisMac, Needs: 1}) || restarted.Needs[0].Machine != extension.ThisMac || restarted.Needs[0].From != extension.ThisMac {
		t.Errorf("the need is this Mac's, counted on it: %+v", restarted)
	}
	held := findings.Compose(given)
	run := func(name, input string) contract.Needs {
		for _, handler := range held.Calls {
			if handler.Meta().Name == name {
				out, err := handler.Invoke(context.Background(), json.RawMessage(input), nil)
				if err != nil {
					t.Fatal(err)
				}
				needs, _ := out.(contract.Needs)
				return needs
			}
		}
		t.Fatalf("no call %s", name)
		return contract.Needs{}
	}
	run("needs.clear", `{"id":"`+restarted.Needs[0].ID+`"}`)
	if got := intrusions(run("needs.list", `{}`)); len(got) != 0 {
		t.Errorf("a cleared need is listed: %q", got)
	}
	held.Tried(context.Background(), devices.Row{Name: "studio", Fingerprint: keyOfStudio})
	if got := intrusions(run("needs.list", `{}`)); len(got) != 1 || !strings.Contains(got[0], "studio tried 3 times") {
		t.Errorf("a frame after a clear: %q", got)
	}
}

// invariant: what a device tried is kept by its key, never by a name: a name the book gives another key later is
// never accused, an honest Mac that renames its machines or is paired under a new name is said by what its own key
// sent alone, and a key the book no longer holds is not said. The words name no call, command or path of what the
// device sent and carry no call, so `needs fix` runs nothing of it; and a Mac that asks over the link is never told.
func TestWhatADeviceTriedIsSaidOfItsKeyAloneAndRunsNothing(t *testing.T) {
	shelf := record.InProcess()
	at := func(rows ...devices.Row) findings.Given {
		return findings.Given{Machines: fleet(extension.ThisMac), Peers: book(rows...), Shelf: func() record.Shelf { return shelf }}
	}
	findings.Compose(at()).Tried(context.Background(), devices.Row{Name: "mini", Fingerprint: keyOfOther})
	for _, c := range []struct {
		rows []devices.Row
		want []string
	}{
		{[]devices.Row{{Name: "mini", Fingerprint: keyOfStudio}}, nil},
		{[]devices.Row{{Name: "studio", Fingerprint: keyOfStudio}}, nil},
		{nil, nil},
		{[]devices.Row{{Name: "studio", Fingerprint: keyOfStudio}, {Name: "old-mini", Fingerprint: keyOfOther}}, []string{"bad: old-mini tried once to reach what this Mac answers to itself alone, and nothing it sent ran"}},
	} {
		if got := intrusions(listed(t, at(c.rows...))); !slices.Equal(got, c.want) {
			t.Errorf("the book %+v: %q, want %q", c.rows, got, c.want)
		}
	}
	given := at(devices.Row{Name: "old-mini", Fingerprint: keyOfOther})
	need := listed(t, given).Needs[0]
	shown, err := invoke(t, given, "needs.show", `{"id":"`+need.ID+`"}`)
	if err != nil || strings.Contains(shown, `"fix"`) || need.Repair != "if old-mini is not a Mac of yours, forget it at this Mac: it reaches nothing from then on" {
		t.Errorf("the need carries a call: %s, %+v (%v)", shown, need, err)
	}
	if _, err := invoke(t, given, "needs.fix", `{"id":"`+need.ID+`"}`); code(err) != "findings.by-hand" {
		t.Errorf("needs fix of what a device tried: %v", err)
	}
	for _, handler := range findings.Compose(given).Calls {
		if handler.Meta().Name != contract.List.Name {
			continue
		}
		far, err := handler.Invoke(devices.Admitting(context.Background(), devices.Row{Name: "laptop"}), json.RawMessage(`{}`), nil)
		if err != nil || len(intrusions(far.(contract.Needs))) != 0 {
			t.Errorf("a Mac that asks over the link is told who this Mac lets in: %+v (%v)", far, err)
		}
	}
}

// invariant: a Mac that cannot be asked what it needs is one unread need of that Mac, ranked after what was found,
// never a silence and never a failure of the list.
func TestAMacThatCannotBeAskedIsANeedNeverASilence(t *testing.T) {
	silent := findings.Reporter{Mac: "Mac mini", Read: func(context.Context) ([]contract.Need, error) { return nil, stopped.Of("Mac mini") }}
	needs := listed(t, findings.Given{Checks: checks(), Machines: fleet("dev"), Reporters: reporting(silent)}).Needs
	last := needs[len(needs)-1]
	if len(needs) != 2 || last.From != "Mac mini" || last.Machine != "Mac mini" || !last.Unread || last.Fix != nil ||
		last.Says != "what Mac mini needs could not be read: the machine is stopped" {
		t.Errorf("the needs: %+v", needs)
	}
}
