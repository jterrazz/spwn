package systems_test

import (
	"io/fs"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

func TestEveryCaseIsAnsweredByItsModelOnEverySystem(t *testing.T) {
	findings, _ := systems.Verify(os.DirFS("."))
	for _, finding := range findings {
		t.Error(finding)
	}
}

func TestEveryClaimOfAModelIsRunByACase(t *testing.T) {
	_, ran := systems.Verify(os.DirFS("."))
	for _, finding := range systems.Unexercised(ran) {
		t.Error(finding)
	}
}

func TestAModelImportsNoOtherModel(t *testing.T) {
	for _, finding := range systems.Apart(os.DirFS(".")) {
		t.Error(finding)
	}
}

func TestARunNoClaimCoversIsAnErrorThatNamesIt(t *testing.T) {
	machine := systems.Ubuntu().Boot(nil)
	for argv, want := range map[string]string{
		"git frobnicate":                             "nobody has proven what `git frobnicate` answers on ubuntu-24.04: add a case",
		"git config --list":                          "nobody has proven what `git config --list` answers on ubuntu-24.04: add a case",
		"git config --global --list":                 "nobody has proven what `git config --global --list` answers on ubuntu-24.04: add a case",
		"git config --global --get commit.gpgsign":   "nobody has proven what `git config --global --get commit.gpgsign` answers on ubuntu-24.04: add a case",
		"git config --global --unset-all user.email": "nobody has proven what `git config --global --unset-all user.email` answers on ubuntu-24.04: add a case",
		"git config --global --add sectionless true": "nobody has proven what `git config --global --add sectionless true` answers on ubuntu-24.04: add a case",
		"apt-get install -y git":                     "nobody has proven what `apt-get install -y git` answers on ubuntu-24.04: add a case",
		"getent passwd admin":                        "nobody has proven what `getent passwd admin` answers on ubuntu-24.04: add a case",
		"stat -c %U:%a /home/admin":                  "nobody has proven what `stat -c %U:%a /home/admin` answers on ubuntu-24.04: add a case",
	} {
		if _, err := machine.Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("%s: got %v, want %q", argv, err, want)
		}
	}
}

func TestTartAnswersNothingThatNeedsARunningMachine(t *testing.T) {
	grounds, err := systems.Grounds()
	if err != nil {
		t.Fatal(err)
	}
	machine := systems.MacOS().Boot(grounds["tart/one"])
	for _, argv := range []string{
		"tart run --no-graphics zeta",
		"tart run --no-graphics --net-bridged=en0 zeta",
		"tart clone ghcr.io/cirruslabs/ubuntu:24.04 dev",
		"tart delete ghcr.io/cirruslabs/ubuntu:24.04",
		"tart clone zeta zeta",
		"tart rename nope zeta",
		"tart exec zeta uname -a",
	} {
		want := "nobody has proven what `" + argv + "` answers on macos: add a case"
		if _, err := machine.Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("%s: got %v, want %q", argv, err, want)
		}
	}
}

func TestAHeldMachineAnswersNoBootNoUntimedStopAndIsHeldOnce(t *testing.T) {
	grounds, err := systems.Grounds()
	if err != nil {
		t.Fatal(err)
	}
	machine := systems.MacOS().Boot(grounds["tart/one"])
	if err := machine.Serve("tart", "held", map[string]string{"MACHINE": "zeta"}); err != nil {
		t.Fatal(err)
	}
	for _, argv := range []string{"tart run --no-graphics zeta", "tart stop zeta"} {
		want := "nobody has proven what `" + argv + "` answers on macos: add a case"
		if _, err := machine.Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("%s: got %v, want %q", argv, err, want)
		}
	}
	for env, want := range map[string]string{
		"zeta": "nobody has proven what tart held map[MACHINE:zeta] leaves on macos: add a case",
		"nope": "nobody has proven what tart held map[MACHINE:nope] leaves on macos: add a case",
	} {
		if err := machine.Serve("tart", "held", map[string]string{"MACHINE": env}); err == nil || err.Error() != want {
			t.Errorf("held %s: got %v, want %q", env, err, want)
		}
	}
	if err := machine.Serve("tart", "booted", nil); err == nil || err.Error() != "no model of tart starts a process called booted" {
		t.Errorf("booted: got %v", err)
	}
}

// value: what the real `tart list --format json` printed on the new Mac mini for a held `zeta` beside a stopped
// `alpha`, byte for byte: its members in the order that run drew.
const printed = "[\n  {\n    \"Running\" : false,\n    \"Accessed\" : \"2026-11-30T00:12:28Z\",\n    \"Disk\" : 0,\n    \"State\" : \"stopped\",\n    \"Size\" : 0,\n    \"Source\" : \"local\",\n    \"Name\" : \"alpha\"\n  },\n  {\n    \"Size\" : 0,\n    \"Disk\" : 0,\n    \"State\" : \"running\",\n    \"Name\" : \"zeta\",\n    \"Running\" : true,\n    \"Source\" : \"local\",\n    \"Accessed\" : \"2026-11-30T00:12:28Z\"\n  }\n]\n"

func TestTheRealJSONListReadInOrderIsTheCaseAndAnotherOrderIsNot(t *testing.T) {
	cases, err := systems.Read(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	said := cases["programs/tart/cases/held-list.spec.yaml"].Runs[1].Stdout
	if !systems.Same(said, program.Keyed(printed)) {
		t.Errorf("the real list read in order is not the case:\n%s", program.Keyed(printed))
	}
	if systems.Same(said, printed) {
		t.Error("the real list as printed, its members in the order that run drew, reads as the case")
	}
	if program.Keyed(program.Keyed(printed)) != program.Keyed(printed) {
		t.Error("a list read in order reads otherwise a second time")
	}
	findings, _ := systems.Verify(tree(map[string]string{
		"programs/tart/cases/list.spec.yaml": "description: list\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: list --format json\n      exit: 0\n      stdout: |\n          [\n            {\n              \"Name\" : \"zeta\",\n              \"Accessed\" : \"{{iso8601}}\"\n            }\n          ]\n",
	}))
	if len(findings) != 1 || !strings.Contains(findings[0], "list.spec.yaml on macos, run 1 `list --format json`: prints") {
		t.Errorf("a case whose members are out of order: got %q", findings)
	}
}

func TestAMomentStandsForOneTimeToTheSecond(t *testing.T) {
	for printed, want := range map[string]bool{
		`"at" : "2026-11-30T00:12:28Z"` + "\n": true,
		`"at" : "2026-11-30 00:12:28"` + "\n":  false,
		`"at" : "2026-11-30T00:12:28Z"`:        false,
		`"at" : "yesterday"` + "\n":            false,
	} {
		if got := systems.Same(`"at" : "{{iso8601}}"`+"\n", printed); got != want {
			t.Errorf("%q: got %t, want %t", printed, got, want)
		}
	}
}

func TestAMacThatLogsNoUserInIsUnproven(t *testing.T) {
	mac := systems.MacOS()
	mac.Ground.LoginUser = ""
	argv := "defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser"
	want := "nobody has proven what `" + argv + "` answers on macos: add a case"
	if _, err := mac.Boot(nil).Run(words(argv), ""); err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

func TestTartIsAProgramOfTheMacAlone(t *testing.T) {
	_, err := systems.Ubuntu().Boot(nil).Run(words("tart --version"), "")
	if want := "ubuntu-24.04 has no tart: a step runs a program the system has"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

func TestAFolderOfMachinesNoCaseLaidIsUnknown(t *testing.T) {
	machine := systems.MacOS().Boot(map[string]string{".tart/vms/zeta/disk.img": ""})
	want := "nobody has proven what `tart list --quiet` answers on macos: add a case"
	if _, err := machine.Run(words("tart list --quiet"), ""); err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

func TestACloneDrawsItsOwnAddressAndIdentifier(t *testing.T) {
	grounds, err := systems.Grounds()
	if err != nil {
		t.Fatal(err)
	}
	machine := systems.MacOS().Boot(grounds["tart/two"])
	for _, argv := range []string{"tart clone alpha beta", "tart clone alpha gamma"} {
		if _, err := machine.Run(words(argv), ""); err != nil {
			t.Fatal(err)
		}
	}
	held := map[string]string{}
	for _, name := range []string{"alpha", "beta", "gamma"} {
		config := machine.State.Files["/Users/admin/.tart/vms/"+name+"/config.json"]
		for _, key := range []string{`"macAddress"`, `"machineIdentifier"`} {
			at := strings.Index(config, key)
			if at < 0 {
				t.Fatalf("%s: no %s in %q", name, key, config)
			}
			line, _, _ := strings.Cut(config[at:], "\n")
			if other, seen := held[line]; seen {
				t.Errorf("%s and %s share %s", other, name, line)
			}
			held[line] = name
		}
		if rest := strings.Count(config, "\n"); rest != strings.Count(machine.State.Files["/Users/admin/.tart/vms/alpha/config.json"], "\n") {
			t.Errorf("%s: %d lines, its source has another count", name, rest)
		}
	}
}

func TestATartCaseRunsWithItsOwnHomeForMachines(t *testing.T) {
	findings, _ := systems.Verify(tree(map[string]string{
		"programs/tart/cases/version.spec.yaml": "description: version\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: --version\n      exit: 0\n      stdout: |\n          2.42.0\n",
	}))
	want := []string{"programs/tart/cases/version.spec.yaml: env [HOME=$WORKDIR]: a case runs with its working directory as the home, `env: [HOME=$WORKDIR, TART_HOME=$WORKDIR/.tart]`, and nothing else"}
	if !slices.Equal(findings, want) {
		t.Errorf("got %q\nwant %q", findings, want)
	}
}

// invariant: du sizes a folder from where the run starts, by the blocks of its files and, on Linux, of its folders;
// one that is not there, and one it cannot wholly read, are said as each system's du says them, never as a size alone.
func TestDuSizesAFolderFromWhereTheRunStartsAndSaysWhatItCouldNotRead(t *testing.T) {
	ground := map[string]string{"cache/a": strings.Repeat("x", 5000), "cache/kept/b": "y"}
	for _, c := range []struct {
		system                    systems.System
		sized, gone, partial, cut string
	}{
		{systems.Ubuntu(), "20\tcache\n", "du: cannot access 'none': No such file or directory\n", "16\tcache\n", "du: cannot read directory 'cache/kept': Permission denied\n"},
		{systems.MacOS(), "12\tcache\n", "du: none: No such file or directory\n", "8\tcache\n", "du: cache/kept: Permission denied\n"},
	} {
		machine := c.system.Boot(ground)
		if answer, err := machine.Run(words("du -skPx cache"), ""); err != nil || answer.Stdout != c.sized || answer.Exit != 0 {
			t.Errorf("%s, the folder: got %+v, %v", c.system.Name, answer, err)
		}
		if answer, err := machine.Run(words("du -skPx none"), ""); err != nil || answer.Stderr != c.gone || answer.Exit != 1 || answer.Stdout != "" {
			t.Errorf("%s, a folder that is not there: got %+v, %v", c.system.Name, answer, err)
		}
		elsewhere := c.system
		elsewhere.Ground.Workdir = "/"
		if answer, err := elsewhere.Boot(ground).Run(words("du -skPx cache"), ""); err != nil || answer.Exit != 1 {
			t.Errorf("%s, a relative folder from the root: got %+v, %v", c.system.Name, answer, err)
		}
		if answer, err := elsewhere.Boot(ground).Run(words("du -skPx "+c.system.Ground.Home+"/cache"), ""); err != nil || answer.Exit != 0 {
			t.Errorf("%s, the folder by its whole path from the root: got %+v, %v", c.system.Name, answer, err)
		}
		shut := c.system
		shut.Ground.Modes = map[string]fs.FileMode{c.system.Ground.Home + "/cache/kept": fs.ModeDir}
		if answer, err := shut.Boot(ground).Run(words("du -skPx cache"), ""); err != nil || answer.Stdout != c.partial || answer.Stderr != c.cut || answer.Exit != 1 {
			t.Errorf("%s, a folder it cannot read: got %+v, %v", c.system.Name, answer, err)
		}
	}
}

func TestAProgramTheSystemDoesNotHaveIsAnError(t *testing.T) {
	bare := systems.Ubuntu()
	bare.Capabilities = nil
	_, err := bare.Boot(nil).Run(words("git config --global --get commit.gpgsign"), "")
	if want := "ubuntu-24.04 has no git: a step runs a program the system has"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

func TestAPathNoOwnerIsNamedForIsTheMachineUsersAndANamedOneIsItsAccounts(t *testing.T) {
	state := systems.Ubuntu().Boot(map[string]string{"laid": ""}).State
	if got := state.Owner("/home/admin/laid"); got != program.MachineUser {
		t.Errorf("a laid file is owned by %v, want the machine's user", got)
	}
	if name, named := program.MachineUser.Account(); named || name != "" {
		t.Errorf("the machine's user names the account %q", name)
	}
	if got := state.Owner("/etc/passwd"); got != program.Account("root") {
		t.Errorf("the accounts file is owned by %v, want root", got)
	}
	argv := "stat -c %U:%a laid"
	want := "nobody has proven what `" + argv + "` answers on ubuntu-24.04: add a case"
	if _, err := systems.Ubuntu().Boot(map[string]string{"laid": ""}).Run(words(argv), ""); err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

func TestAServiceInAStateNoCaseHasSaidIsUnproven(t *testing.T) {
	ubuntu := systems.Ubuntu()
	ubuntu.Ground.Services = map[string]program.Service{"cron": {Activity: program.Inactive, Startup: program.Enabled}}
	argv := "systemctl is-active cron"
	want := "nobody has proven what `" + argv + "` answers on ubuntu-24.04: add a case"
	if _, err := ubuntu.Boot(nil).Run(words(argv), ""); err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
	if got := ubuntu.Boot(nil).Observe()["systemctl"]; !slices.Equal(got, []string{"cron inactive enabled"}) {
		t.Errorf("systemctl reads %q", got)
	}
}

func TestATailnetThatServesAPortIsUnprovenAndReadByItsPortAndTarget(t *testing.T) {
	mac := systems.MacOS()
	mac.Ground.Shares = map[program.Port]program.Target{443: {Port: 5173}}
	argv := "tailscale serve status --json"
	want := "nobody has proven what `" + argv + "` answers on macos: add a case"
	if _, err := mac.Boot(nil).Run(words(argv), ""); err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
	if got := mac.Boot(nil).Observe()["tailscale"]; !slices.Equal(got, []string{"443 http://127.0.0.1:5173"}) {
		t.Errorf("tailscale reads %q", got)
	}
}

// invariant: a check no case can say is unproven: a port nobody listens on, or listened on at another loopback, a port
// Ubuntu's table of services names, a process that speaks no HTTP asked by curl, and a host the state holds no network
// for.
func TestACheckNoCaseCanSayIsUnproven(t *testing.T) {
	ubuntu := systems.Ubuntu()
	ubuntu.Ground.Listening = []program.Listener{
		{Address: "127.0.0.1", Port: 50080, HTTP: 200}, {Address: "0.0.0.0", Port: 50432}, {Address: "127.0.0.1", Port: 57000}, {Address: "::1", Port: 50433},
	}
	for _, argv := range []string{
		"curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50081/health",
		"curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50432/health",
		"curl -fsS -o /dev/null --max-time 5 -- https://127.0.0.1:50080/health",
		"curl -fsS -o /dev/null --max-time 5 -- http://web.example:50080/health",
		"nc -z -w 5 127.0.0.1 50081",
		"nc -z -w 5 127.0.0.1 50433",
		"nc -z -w 5 127.0.0.1 57000",
		"nc -z -w 5 web.example 50432",
	} {
		want := "nobody has proven what `" + argv + "` answers on ubuntu-24.04: add a case"
		if _, err := ubuntu.Boot(nil).Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("got %v, want %q", err, want)
		}
	}
	if answer, err := ubuntu.Boot(nil).Run(words("nc -z -w 5 127.0.0.1 50432"), ""); err != nil || answer.Exit != 0 {
		t.Errorf("a port listened on every interface of IPv4 is not reached at its loopback: %+v, %v", answer, err)
	}
}

func TestASignedInNodeServesAPortOnceAndTakesItBackByTheVerbItWasServedBy(t *testing.T) {
	machine := systems.Ubuntu().Boot(nil)
	if err := machine.Serve("tailscale", "signed-in", map[string]string{"NAME": "box.tail0.ts.net"}); err != nil {
		t.Fatal(err)
	}
	if answer, err := machine.Run(words("tailscale funnel --bg --https 443 http://127.0.0.1:8080"), ""); err != nil || answer.Exit != 0 {
		t.Fatalf("got %+v, %v", answer, err)
	}
	if got := machine.Observe()["tailscale"]; !slices.Equal(got, []string{"443 http://127.0.0.1:8080 funnel"}) {
		t.Errorf("tailscale reads %q", got)
	}
	for _, argv := range []string{"tailscale serve --bg --https 443 http://127.0.0.1:9090", "tailscale serve --https 443 off", "tailscale funnel --bg --https 3000 http://127.0.0.1:3000", "tailscale serve --bg --https 3000 http://10.0.0.2:3000"} {
		want := "nobody has proven what `" + argv + "` answers on ubuntu-24.04: add a case"
		if _, err := machine.Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("got %v, want %q", err, want)
		}
	}
	if err := machine.Serve("tailscale", "signed-in", map[string]string{"NAME": "other.tail0.ts.net"}); err == nil {
		t.Error("a node signed in was signed in again")
	}
}

func TestARunAsRootIsAnsweredOnlyByAClaimAsRootAndNamedBehindSudo(t *testing.T) {
	machine := systems.Ubuntu().Boot(nil)
	if answer, err := machine.Run(words("sudo -n apt-get install -y -qq tailscale"), ""); err != nil || answer != (program.Answer{}) {
		t.Errorf("an install as root of a package held at the archive's newest answered %+v, %v", answer, err)
	}
	if !slices.Equal(machine.Ran, []string{"sudo -n apt-get install -y -qq <name>"}) {
		t.Errorf("ran %v", machine.Ran)
	}
	for _, argv := range []string{"sudo -n apt-get install -y -qq git", "sudo -n apt-get install -y -qq hello", "sudo apt-get install -y -qq git", "sudo -n"} {
		want := "nobody has proven what `" + argv + "` answers on ubuntu-24.04: add a case"
		if _, err := machine.Run(words(argv), ""); err == nil || err.Error() != want {
			t.Errorf("got %v, want %q", err, want)
		}
	}
	if answer, _ := machine.Run(words("apt-get install -y -qq git"), ""); answer.Exit != 100 {
		t.Errorf("an install as the user answered %+v", answer)
	}
	if _, err := systems.MacOS().Boot(nil).Run(words("sudo -n brew list --cask"), ""); err == nil || err.Error() != "macos has no sudo: a step runs a program the system has" {
		t.Errorf("got %v", err)
	}
}

// value: a program no system has, as a proof makes one up: `chime <word>` prints its word and remembers it.
func chime() program.Model {
	return program.Model{Program: "chime", Claims: []program.Claim{{Shape: "<word>", Answer: func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		next := state.Clone()
		next.Files[state.Home+"/.chimed"] += words["word"] + "\n"
		return program.Answer{Stdout: next.Files[state.Home+"/.chimed"]}, next
	}}}}
}

func TestAProgramAProofMakesUpIsAnsweredByItsModelFromTheStateItsRunsLeave(t *testing.T) {
	for _, system := range systems.All() {
		machine := system.With(chime()).Boot(nil)
		_, _ = machine.Run(words("chime ding"), "")
		answer, err := machine.Run(words("chime dong"), "")
		if err != nil || answer.Stdout != "ding\ndong\n" || !slices.Equal(machine.Ran, []string{"chime <word>", "chime <word>"}) {
			t.Errorf("%s: answered %+v, %v, ran %v", system.Name, answer, err, machine.Ran)
		}
		if _, err := system.Boot(nil).Run(words("chime ding"), ""); err == nil {
			t.Errorf("%s: a system answers a program no proof handed it", system.Name)
		}
	}
}

func TestAProgramAProofMakesUpNeverStandsForOneModelledHere(t *testing.T) {
	git := program.Model{Program: "git", Claims: []program.Claim{{Shape: "<word>", Answer: func(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
		return program.Answer{Stdout: "made up\n"}, state
	}}}}
	_, err := systems.Ubuntu().With(git).Boot(nil).Run(words("git status"), "")
	if want := "`git` is modelled by specs/systems: a proof models only a program it makes up"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

// value: a tree of the fake systems with one case, as each fixture below breaks it.
func tree(files map[string]string) fstest.MapFS {
	fsys := fstest.MapFS{}
	for name, content := range files {
		fsys[name] = &fstest.MapFile{Data: []byte(content)}
	}
	return fsys
}

const setting = "description: set\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global commit.gpgsign true\n      exit: 0\n"

func TestACaseItsModelAnswersOtherwiseIsRefusedOnEachSystem(t *testing.T) {
	findings, _ := systems.Verify(tree(map[string]string{
		"programs/git/cases/signed.spec.yaml":               "description: signed\nfixture: ./__fixtures__/signed/\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global --get commit.gpgsign\n      exit: 0\n      stdout: |\n          false\n",
		"programs/git/cases/__fixtures__/signed/.gitconfig": "[commit]\n\tgpgsign = true\n",
		"programs/git/cases/refused.spec.yaml":              strings.Replace(setting, "exit: 0\n", "exit: 1\n", 1),
		"programs/git/cases/absent.spec.yaml":               strings.Replace(setting, "commit.gpgsign true", "--get commit.gpgsign", 1),
	}))
	want := []string{
		"programs/git/cases/absent.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on macos: add a case",
		"programs/git/cases/absent.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on ubuntu-24.04: add a case",
		"programs/git/cases/refused.spec.yaml on macos, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1",
		"programs/git/cases/refused.spec.yaml on ubuntu-24.04, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1",
		"programs/git/cases/signed.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: prints \"true\\n\" on stdout, the case says \"false\\n\"",
		"programs/git/cases/signed.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: prints \"true\\n\" on stdout, the case says \"false\\n\"",
	}
	if !slices.Equal(findings, want) {
		t.Errorf("got %q\nwant %q", findings, want)
	}
}

func TestACaseNoSystemCanRunOrOutsideItsHomeIsRefused(t *testing.T) {
	findings, _ := systems.Verify(tree(map[string]string{
		"programs/winget/cases/list.spec.yaml":   "description: winget\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: list\n      exit: 0\n",
		"programs/git/cases/homeless.spec.yaml":  strings.Replace(setting, "env:\n    - HOME=$WORKDIR\n", "", 1),
		"programs/git/cases/elsewhere.spec.yaml": strings.Replace(setting, "env:\n", "fixture: ../signed/\nenv:\n", 1),
	}))
	want := []string{
		"programs/git/cases/elsewhere.spec.yaml: fixture \"../signed/\": a ground is a folder under the `__fixtures__/` beside the case, written `./__fixtures__/<name>/`",
		"programs/git/cases/homeless.spec.yaml: env []: a case runs with its working directory as the home, `env: [HOME=$WORKDIR]`, and nothing else",
		"programs/winget/cases/list.spec.yaml: runs winget, which no system has: a case runs on a system that has its program and its kernel",
	}
	if !slices.Equal(findings, want) {
		t.Errorf("got %q\nwant %q", findings, want)
	}
}

func TestAClaimNoCaseRunsIsSaid(t *testing.T) {
	_, ran := systems.Verify(tree(map[string]string{"programs/git/cases/set.spec.yaml": setting}))
	want := []string{
		"a claim nobody proved: `apt-get install -y -qq <name>`: add a case that runs it",
		"a claim nobody proved: `brew list --cask`: add a case that runs it",
		"a claim nobody proved: `caffeinate -i -t <seconds>`: add a case that runs it",
		"a claim nobody proved: `caffeinate -i -w <process> -t <seconds>`: add a case that runs it",
		"a claim nobody proved: `cat /proc/diskstats`: add a case that runs it",
		"a claim nobody proved: `cat /proc/loadavg`: add a case that runs it",
		"a claim nobody proved: `cat /proc/meminfo`: add a case that runs it",
		"a claim nobody proved: `cat /proc/net/dev`: add a case that runs it",
		"a claim nobody proved: `curl -fsS -o /dev/null --max-time 5 -- <url>`: add a case that runs it",
		"a claim nobody proved: `date +%z`: add a case that runs it",
		"a claim nobody proved: `date -u +%Y-%m-%dT%H:%M:%SZ`: add a case that runs it",
		"a claim nobody proved: `defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser`: add a case that runs it",
		"a claim nobody proved: `df -Pk /System/Volumes/Data`: add a case that runs it",
		"a claim nobody proved: `df -Pk /`: add a case that runs it",
		"a claim nobody proved: `dpkg-query --show --showformat=${Version}\\n <name>`: add a case that runs it",
		"a claim nobody proved: `du -skPx <path>`: add a case that runs it",
		"a claim nobody proved: `getent passwd <name>`: add a case that runs it",
		"a claim nobody proved: `gh api user --jq .login`: add a case that runs it",
		"a claim nobody proved: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C <copy> fetch --quiet --no-tags -- <address> HEAD`: add a case that runs it",
		"a claim nobody proved: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- <address> <into>`: add a case that runs it",
		"a claim nobody proved: `git config --file <path> <key> <value>`: add a case that runs it",
		"a claim nobody proved: `git config --global --add <key> <value>`: add a case that runs it",
		"a claim nobody proved: `git config --global --fixed-value --unset-all <key> <value>`: add a case that runs it",
		"a claim nobody proved: `git config --global --get <key>`: add a case that runs it",
		"a claim nobody proved: `git config --global --includes --list`: add a case that runs it",
		"a claim nobody proved: `git config --global --list`: add a case that runs it",
		"a claim nobody proved: `git config --global --unset-all <key>`: add a case that runs it",
		"a claim nobody proved: `git init --quiet <folder>`: add a case that runs it",
		"a claim nobody proved: `id -u`: add a case that runs it",
		"a claim nobody proved: `ioreg -r -c IOBlockStorageDriver -k Statistics`: add a case that runs it",
		"a claim nobody proved: `launchctl bootout <target>`: add a case that runs it",
		"a claim nobody proved: `launchctl list`: add a case that runs it",
		"a claim nobody proved: `lsof -nP -iTCP -sTCP:LISTEN -Fn`: add a case that runs it",
		"a claim nobody proved: `mkdir -p <path>`: add a case that runs it",
		"a claim nobody proved: `nc -z -w 5 <host> <port>`: add a case that runs it",
		"a claim nobody proved: `netstat -ib`: add a case that runs it",
		"a claim nobody proved: `npm config get cache`: add a case that runs it",
		"a claim nobody proved: `npm whoami --logs-max=0`: add a case that runs it",
		"a claim nobody proved: `nproc`: add a case that runs it",
		"a claim nobody proved: `pmset -g batt`: add a case that runs it",
		"a claim nobody proved: `printenv HOME`: add a case that runs it",
		"a claim nobody proved: `rm -f <path>`: add a case that runs it",
		"a claim nobody proved: `ss -Hltn`: add a case that runs it",
		"a claim nobody proved: `stat -c %U:%a <path>`: add a case that runs it",
		"a claim nobody proved: `stat -c %a <path>`: add a case that runs it",
		"a claim nobody proved: `sudo -n apt-get install -y -qq <name>`: add a case that runs it",
		"a claim nobody proved: `sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count`: add a case that runs it",
		"a claim nobody proved: `sysctl -n hw.ncpu`: add a case that runs it",
		"a claim nobody proved: `sysctl -n vm.loadavg`: add a case that runs it",
		"a claim nobody proved: `systemctl is-active <unit>`: add a case that runs it",
		"a claim nobody proved: `systemctl is-enabled <unit>`: add a case that runs it",
		"a claim nobody proved: `tailscale funnel --bg --https <port> <target>`: add a case that runs it",
		"a claim nobody proved: `tailscale funnel --https <port> off`: add a case that runs it",
		"a claim nobody proved: `tailscale funnel status --json`: add a case that runs it",
		"a claim nobody proved: `tailscale serve --bg --http <port> <target>`: add a case that runs it",
		"a claim nobody proved: `tailscale serve --bg --https <port> <target>`: add a case that runs it",
		"a claim nobody proved: `tailscale serve --http <port> off`: add a case that runs it",
		"a claim nobody proved: `tailscale serve --https <port> off`: add a case that runs it",
		"a claim nobody proved: `tailscale serve status --json`: add a case that runs it",
		"a claim nobody proved: `tailscale status`: add a case that runs it",
		"a claim nobody proved: `tart --version`: add a case that runs it",
		"a claim nobody proved: `tart clone <from> <to>`: add a case that runs it",
		"a claim nobody proved: `tart delete <name>`: add a case that runs it",
		"a claim nobody proved: `tart exec <name> <command>`: add a case that runs it",
		"a claim nobody proved: `tart ip <name> --resolver arp`: add a case that runs it",
		"a claim nobody proved: `tart ip <name> --wait <seconds> --resolver arp`: add a case that runs it",
		"a claim nobody proved: `tart ip <name> --wait <seconds>`: add a case that runs it",
		"a claim nobody proved: `tart ip <name>`: add a case that runs it",
		"a claim nobody proved: `tart list --format json`: add a case that runs it",
		"a claim nobody proved: `tart list --quiet`: add a case that runs it",
		"a claim nobody proved: `tart rename <from> <to>`: add a case that runs it",
		"a claim nobody proved: `tart run --no-graphics --net-bridged <interface> <name>`: add a case that runs it",
		"a claim nobody proved: `tart run --no-graphics <name>`: add a case that runs it",
		"a claim nobody proved: `tart set <name> --random-mac`: add a case that runs it",
		"a claim nobody proved: `tart stop --timeout <seconds> <name>`: add a case that runs it",
		"a claim nobody proved: `tart stop <name>`: add a case that runs it",
		"a claim nobody proved: `true`: add a case that runs it",
		"a claim nobody proved: `uname -s`: add a case that runs it",
	}
	if got := systems.Unexercised(ran); !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func TestAModelThatImportsAnotherIsRefused(t *testing.T) {
	got := systems.Apart(tree(map[string]string{
		"programs/git/model.go": "package git\n\nimport _ \"spwn.sh/specs/systems/programs/ssh\"\n",
		"programs/ssh/model.go": "package ssh\n\nimport _ \"spwn.sh/specs/systems/program\"\n",
	}))
	want := []string{"programs/git/model.go: imports specs/systems/programs/ssh: a model imports no other model; two programs meet in the state"}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func words(run string) []string {
	return strings.Fields(run)
}
