package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

func halt(folder string) {
	mark := filepath.Join(folder, "running")
	if closing, err := os.OpenFile(mark, os.O_WRONLY|syscall.O_NONBLOCK, 0); err == nil {
		_ = closing.Close()
	}
	_ = os.Remove(mark)
}

func main() {
	home, args := os.Getenv("TART_HOME"), os.Args[1:]
	if home == "" || len(args) == 0 {
		os.Exit(9)
	}
	machines := filepath.Join(home, "vms")
	at := func(name string) string { return filepath.Join(machines, name) }
	there := func(name string) bool { _, err := os.Stat(at(name)); return err == nil }
	running := func(name string) bool { _, err := os.Stat(filepath.Join(at(name), "running")); return err == nil }
	refuse := func(said string) { fmt.Fprintln(os.Stderr, said); os.Exit(1) }
	switch args[0] {
	case "list":
		entries, _ := os.ReadDir(machines)
		listed := []string{}
		for _, entry := range entries {
			listed = append(listed, fmt.Sprintf("{\"Name\":%q,\"Source\":\"local\",\"Running\":%v,\"Disk\":50}", entry.Name(), running(entry.Name())))
		}
		fmt.Printf("[%s]\n", strings.Join(listed, ","))
	case "clone":
		from, to := args[1], args[2]
		if !there(from) {
			refuse(fmt.Sprintf("VM %q does not exist", from))
		}
		if there(to) {
			refuse(fmt.Sprintf("VM %q already exists", to))
		}
		config, _ := os.ReadFile(filepath.Join(at(from), "config.json"))
		_ = os.MkdirAll(at(to), 0o700)
		_ = os.WriteFile(filepath.Join(at(to), "config.json"), config, 0o600)
	case "run":
		name := args[len(args)-1]
		if !there(name) {
			refuse(fmt.Sprintf("VM %q does not exist", name))
		}
		mark := filepath.Join(at(name), "running")
		if err := syscall.Mkfifo(mark, 0o600); err != nil {
			refuse(err.Error())
		}
		parent := os.Getppid()
		for {
			if _, err := os.Stat(mark); err != nil || os.Getppid() != parent {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}
		_ = os.Remove(mark)
	case "stop":
		halt(at(args[len(args)-1]))
	case "delete":
		if running(args[1]) {
			refuse(fmt.Sprintf("VM %q is running", args[1]))
		}
		_ = os.RemoveAll(at(args[1]))
	case "exec":
		name := args[1]
		switch {
		case !there(name):
			refuse(fmt.Sprintf("VM %q does not exist", name))
		case !running(name):
			refuse(fmt.Sprintf("VM %q is not running", name))
		}
		said := strings.Join(args[2:], " ")
		if strings.Contains(said, "poweroff") || strings.Contains(said, "shutdown") {
			halt(at(name))
		}
		if said == "/bin/cat /etc/ssh/ssh_host_ed25519_key.pub" {
			fmt.Println("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@guest")
			return
		}
		if len(args) > 2 {
			script := filepath.Join(home, "programs", filepath.Base(args[2]))
			if _, err := os.Stat(script); err == nil {
				run := exec.Command("/bin/sh", append([]string{script}, args[3:]...)...)
				run.Stdout, run.Stderr = os.Stdout, os.Stderr
				if err := run.Run(); err != nil {
					os.Exit(run.ProcessState.ExitCode())
				}
			}
		}
	case "set":
	case "ip":
		fmt.Println("192.0.2.1")
	default:
		os.Exit(9)
	}
}
