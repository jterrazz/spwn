package main

import (
	"flag"
	"fmt"
	"os"
	"runtime"
)

// value: how the real run is started, by hand, on a Mac whose engine of today makes a throwaway guest, never by the
// gate; and the two words only the run itself calls, inside the guest.
const usage = `usage:
  make systems-real SYSTEM=<system> [ONLY=<program>] MACHINES=<command>
  go run ./specs/systems/real run -system <system> [-only <program>] -machines <command> [-name <guest>] [-guest <binary>]
  real guest -system <system> [-only <program>] -marker <said> <folder>
                                                            inside a guest the runner made: run its cases, print what
                                                            each run said; refused anywhere else
  real hold <config>                                        inside the guest: hold a machine's lock, as tart run does`

func main() {
	if err := dispatch(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func dispatch(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("%s", usage)
	}
	switch args[0] {
	case "hold":
		if len(args) != 2 {
			return fmt.Errorf("%s", usage)
		}
		return holdUntilClosed(args[1], os.Stdin)
	case "guest":
		flags := flag.NewFlagSet("guest", flag.ContinueOnError)
		system := flags.String("system", "", "the system this guest is")
		only := flags.String("only", "", "the one program whose cases run")
		said := flags.String("marker", "", "what the runner wrote in the guest's marker when it made it")
		if err := flags.Parse(args[1:]); err != nil || flags.NArg() != 1 {
			return fmt.Errorf("%s", usage)
		}
		written, _ := os.ReadFile(marker)
		in, err := admit(here{System: *system, Said: *said, Written: string(written), GOOS: runtime.GOOS, Release: release(), Home: os.Getenv("HOME"), Temp: os.TempDir()})
		if err != nil {
			return err
		}
		return guest(in, *system, *only, flags.Arg(0), os.Stdout)
	case "run":
		flags := flag.NewFlagSet("run", flag.ContinueOnError)
		var r run
		flags.StringVar(&r.System, "system", "", "the system to attest")
		flags.StringVar(&r.Only, "only", "", "the one program whose cases run")
		flags.StringVar(&r.Machines, "machines", "", "the command of today's engine that makes and deletes a throwaway guest")
		flags.StringVar(&r.Name, "name", "", "the throwaway guest's name")
		flags.StringVar(&r.Guest, "guest", "", "this runner already built for the guest, instead of building it")
		if err := flags.Parse(args[1:]); err != nil || flags.NArg() != 0 {
			return fmt.Errorf("%s", usage)
		}
		return r.attest(".")
	}
	return fmt.Errorf("%s", usage)
}
