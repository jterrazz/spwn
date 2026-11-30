package application

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
)

// invariant: a plain quit lists no machine and asks nothing of the program that runs them, so it closes even when
// that program does not answer. Asked to stop the machines, the quit lists them, and each one that runs is stopped
// first, its disk kept: machines that cannot be listed, or one that cannot be stopped, refuse the quit, so Spwn stays
// open; one whose stop is refused, since the released Spwn still runs it, is said as kept. The process is asked to end once
// the call has answered.
func (e Engine) Quit(ctx context.Context, in contract.QuitInput) (contract.Quit, error) {
	quit := contract.Quit{Stopped: []string{}}
	if in.StopMachines != "" {
		names, err := e.Fleet.Names(ctx)
		if err != nil {
			return contract.Quit{}, contract.MachinesUnread.Because("machines", err)
		}
		for _, name := range slices.Sorted(slices.Values(names)) {
			stopped, err := e.Fleet.Stop(ctx, name)
			var refused *failure.Error
			if errors.As(err, &refused) && refused.Mode.Type == failure.Refused {
				return contract.Quit{}, contract.MachineKept.Of(name)
			}
			if err != nil {
				return contract.Quit{}, err
			}
			if stopped {
				quit.Stopped = append(quit.Stopped, name)
			}
		}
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

// invariant: the doctor writes nothing, and starts no program but the one that runs the machines, asked to list them
// by the engine alone: it reads the place of the program's state, the program the caller's terminal finds first by
// its name in the PATH the caller sends, never the PATH of the process that answers, then, in the engine, whether the
// program that runs the machines answers, and otherwise whether an engine answers. It says each thing that is wrong
// with its repair, in the order of the checks.
func (e Engine) Doctor(ctx context.Context, in contract.DoctorInput) (contract.Doctor, error) {
	doctor := contract.Doctor{Findings: []contract.Finding{}}
	if foreign := e.Process.Foreign(); foreign != "" {
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "state",
			Says:   fmt.Sprintf("the folder of Spwn's state is not its own: %s", foreign),
			Repair: "move aside what stands at that place, then open Spwn: its engine makes its own folder there",
		})
	}
	switch first, own := e.Process.First(configuration.Program, filepath.SplitList(in.Path)); {
	case first == "":
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "install",
			Says:   fmt.Sprintf("no program named %s is on PATH, so a terminal cannot run Spwn", configuration.Program),
			Repair: "put the folder of Spwn's command on PATH, then run doctor again",
		})
	case !own:
		doctor.Findings = append(doctor.Findings, contract.Finding{
			Check:  "path",
			Says:   fmt.Sprintf("another program comes first on PATH under the name of Spwn, so a terminal runs it instead: %s", first),
			Repair: "remove that program, or put the folder of this Spwn before its folder on PATH",
		})
	}
	if e.Process.Held() {
		if _, err := e.Fleet.Names(ctx); err != nil {
			doctor.Findings = append(doctor.Findings, contract.Finding{
				Check:  "hypervisor",
				Says:   "the program that runs the machines does not answer: " + sentence(err),
				Repair: "check that the program that runs the machines is installed on the PATH Spwn was opened with, and answers, then run doctor again",
			})
		}
		return doctor, nil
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
		Says:   "Spwn is not open, so the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked",
		Repair: "open Spwn, then run doctor again",
	})
	return doctor, nil
}

// value: a failure as a person reads it in a finding: its sentence, what it is about, then why, a cause that is a
// failure itself told by its own sentence, and never by its code. Every word a tool or a caller wrote is screened.
func sentence(err error) string {
	var known *failure.Error
	if !errors.As(err, &known) {
		return secret.Kept(err.Error())
	}
	said := known.Mode.When
	if known.Subject != "" {
		said += ": " + secret.Kept(known.Subject)
	}
	if known.Cause != nil {
		said += ": " + sentence(known.Cause)
	}
	return said
}
