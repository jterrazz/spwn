package application

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/failure"
)

// invariant: quitting touches no machine: it names the ones it leaves as they are, and asks the process to end once
// the call has answered.
func (e Engine) Quit(ctx context.Context, _ contract.NoInput) (contract.Quit, error) {
	names, _ := e.Fleet.Names(ctx)
	quit := contract.Quit{Kept: append([]string{}, names...)}
	slices.Sort(quit.Kept)
	e.Process.End(false)
	return quit, nil
}

func (e Engine) Restart(context.Context, contract.NoInput) (contract.Restart, error) {
	e.Process.End(true)
	return contract.Restart{PID: e.PID}, nil
}

// value: how many lines are read when none is said.
const lastLines = 50

var span = regexp.MustCompile(`^([1-9][0-9]*)([mhd])$`)

// invariant: the lines are the last ones the engine wrote, oldest first: filtered by the part that wrote them, then by
// how far back from the clock, then cut to the number asked from the end.
func (e Engine) Logs(ctx context.Context, in contract.LogsInput) (contract.Logs, error) {
	count := lastLines
	if in.Lines != "" {
		n, err := strconv.Atoi(in.Lines)
		if err != nil || n < 0 {
			return contract.Logs{}, contract.BadLines.Of(in.Lines)
		}
		count = n
	}
	var since time.Time
	if in.Since != "" {
		parts := span.FindStringSubmatch(in.Since)
		if parts == nil {
			return contract.Logs{}, contract.BadSince.Of(in.Since)
		}
		n, _ := strconv.Atoi(parts[1])
		unit := map[string]time.Duration{"m": time.Minute, "h": time.Hour, "d": 24 * time.Hour}[parts[2]]
		since = e.Clock.Now().Add(-time.Duration(n) * unit)
	}
	lines, err := e.Process.Lines(ctx)
	if err != nil {
		return contract.Logs{}, contract.LogsUnread.Of(failure.From(err).Subject)
	}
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
	if count > 0 && len(kept) > count {
		kept = kept[len(kept)-count:]
	}
	return contract.Logs{Lines: kept}, nil
}

// invariant: the doctor writes nothing and starts nothing: it reads the place of the program's state and whether its
// engine answers, and says each thing that is wrong with its repair, in the order of the checks.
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
