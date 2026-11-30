package application

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
)

// invariant: quitting stops a machine only when it is asked to: then each machine that runs is stopped first, its
// disk kept, and a machine that cannot be stopped refuses the quit, so Spwn stays open. Every other machine is named
// as left as it is, and the process is asked to end once the call has answered. Machines that cannot be listed
// refuse the quit too.
func (e Engine) Quit(ctx context.Context, in contract.QuitInput) (contract.Quit, error) {
	names, err := e.Fleet.Names(ctx)
	if err != nil {
		return contract.Quit{}, contract.MachinesUnread.Because("machines", err)
	}
	names = slices.Sorted(slices.Values(names))
	quit := contract.Quit{Kept: []string{}, Stopped: []string{}}
	for _, name := range names {
		if in.StopMachines != "" {
			stopped, err := e.Fleet.Stop(ctx, name)
			if err != nil {
				return contract.Quit{}, err
			}
			if stopped {
				quit.Stopped = append(quit.Stopped, name)
				continue
			}
		}
		quit.Kept = append(quit.Kept, name)
	}
	e.Process.End(false)
	return quit, nil
}

// invariant: the plan of a quit is the quit said in its order, the machines stopped first only when it is asked to,
// with the one file it writes, the log of the engine; nothing is stopped or ended to say it.
func (e Engine) QuitPlan(_ context.Context, in contract.QuitInput) (call.Plan, error) {
	machines := "leave every machine as it is: the ones that run keep running"
	if in.StopMachines != "" {
		machines = "stop each machine that runs, its disk kept; one that refuses to stop refuses the quit, and Spwn stays open"
	}
	plan := call.Plan{Steps: []string{
		machines,
		"take no new call, and wait for every call already taken to answer",
		"end every watch",
		"release the socket and the lock, and end the engine",
	}, Writes: []string{}}
	if file := e.Log.File(); file != "" {
		plan.Writes = append(plan.Writes, file)
	}
	return plan, nil
}

func (e Engine) Restart(context.Context, contract.NoInput) (contract.Restart, error) {
	e.Process.End(true)
	return contract.Restart{PID: e.PID}, nil
}

// invariant: the plan of a restart is the restart said in its order, with the one file it writes, the log of the
// engine, where it says it restarts and opens again; nothing is ended to say it.
func (e Engine) RestartPlan(context.Context, contract.NoInput) (call.Plan, error) {
	plan := call.Plan{Steps: []string{
		"take no new call, and wait for every call already taken to answer",
		"end every watch",
		"release the socket and the lock",
		"start the engine again in the same process, so the app that holds it never sees it end",
		"answer again on the same socket, the machines that run still running",
	}, Writes: []string{}}
	if file := e.Log.File(); file != "" {
		plan.Writes = append(plan.Writes, file)
	}
	return plan, nil
}

// value: how many lines are read when none is said.
const lastLines = 50

var span = regexp.MustCompile(`^([1-9][0-9]*)([mhd])$`)

// invariant: the lines are the last ones the engine wrote, oldest first: filtered by the part that wrote them, then by
// how far back from the clock, then cut to the number asked from the end. While it follows, each line written after is
// answered as it comes, under the same filters, and no count cuts it.
func (e Engine) Logs(ctx context.Context, in contract.LogsInput, each func(contract.Logs)) error {
	count := lastLines
	if in.Lines != "" {
		n, err := strconv.Atoi(in.Lines)
		if err != nil || n < 0 {
			return contract.BadLines.Of(in.Lines)
		}
		count = n
	}
	var since time.Time
	if in.Since != "" {
		parts := span.FindStringSubmatch(in.Since)
		if parts == nil {
			return contract.BadSince.Of(in.Since)
		}
		n, _ := strconv.Atoi(parts[1])
		unit := map[string]time.Duration{"m": time.Minute, "h": time.Hour, "d": 24 * time.Hour}[parts[2]]
		since = e.Clock.Now().Add(-time.Duration(n) * unit)
	}
	kept := func(lines []contract.Line) []contract.Line {
		kept := []contract.Line{}
		for _, line := range lines {
			if in.Extension != "" && line.From != in.Extension {
				continue
			}
			if at, err := time.Parse(time.RFC3339, line.At); !since.IsZero() && (err != nil || at.Before(since)) {
				continue
			}
			kept = append(kept, line)
		}
		return kept
	}
	first := true
	err := e.Log.Read(ctx, in.Follow != "", func(lines []contract.Line) {
		shown := kept(lines)
		if first {
			first = false
			if count > 0 && len(shown) > count {
				shown = shown[len(shown)-count:]
			}
			each(contract.Logs{Lines: shown})
			return
		}
		if len(shown) > 0 {
			each(contract.Logs{Lines: shown})
		}
	})
	if err != nil {
		return contract.LogsUnread.Of(failure.From(err).Subject)
	}
	return nil
}

// invariant: the doctor writes nothing and starts nothing: it reads the place of the program's state, the program the
// terminal finds first by its name, and whether an engine answers, and says each thing that is wrong with its repair,
// in the order of the checks. The engine itself reads only its place: the folders it searches are Spwn Next's, never
// the ones of a terminal.
func (e Engine) Doctor(context.Context, contract.NoInput) (contract.Doctor, error) {
	doctor := contract.Doctor{Findings: []contract.Finding{}}
	if foreign := e.Process.Foreign(); foreign != "" {
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "state",
			Says:   fmt.Sprintf("the folder of Spwn's state is not its own: %s", foreign),
			Repair: "move aside what stands at that place, then open Spwn: its engine makes its own folder there",
		})
	}
	if e.Process.Held() {
		return doctor, nil
	}
	if other := e.Process.Shadowed(configuration.Program, e.Search); other != "" {
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "path",
			Says:   fmt.Sprintf("another program comes first on PATH under the name of Spwn, so a terminal runs it instead: %s", other),
			Repair: "remove that program, or put the folder of this Spwn before its folder on PATH",
		})
	}
	if e.Process.Answers() {
		return doctor, nil
	}
	if socket := e.Process.Stale(); socket != "" {
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "socket",
			Says:   fmt.Sprintf("a socket is left at the place of the engine, and no engine answers on it: %s", socket),
			Repair: "open Spwn: its engine removes a socket that answers nobody before it binds its own",
		})
	}
	doctor.Findings = append(doctor.Findings, contract.Finding{
		Check:  "open",
		Says:   "Spwn is not open, so its permissions, its needs and the link to each paired Mac are not checked",
		Repair: "open Spwn, then run doctor again",
	})
	return doctor, nil
}
