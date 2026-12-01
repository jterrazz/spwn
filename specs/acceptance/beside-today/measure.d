#pragma D option quiet
#pragma D option switchrate=10hz
#pragma D option bufsize=16m
#pragma D option dynvarsize=32m

/* value: the trace of `measure.sh`: every process the engine and its clients start, by fork, with the program it runs (the
   path the kernel was handed); every file any of them opens to write, and every rename, removal, folder made, change
   of mode, bind, listen and connect. A process is followed from the first spwn-next down, and forgotten at its exit.
   The words of a run are not read: the page of a forked child that holds them is not resident at execve, so they
   cannot be copied in; the released command line writes its own words down. */

int tracked[int];

proc:::create
/execname == "spwn-next" || tracked[pid]/
{
	tracked[args[0]->pr_pid] = 1;
	printf("%d fork %d %d\n", walltimestamp / 1000000000, pid, args[0]->pr_pid);
}

proc:::exit
/tracked[pid]/
{
	tracked[pid] = 0;
}

proc:::exec
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d argv %d %s\n", walltimestamp / 1000000000, pid, stringof(args[0]));
}

syscall::open:entry, syscall::open_nocancel:entry
/(execname == "spwn-next" || tracked[pid]) && (arg1 & 0x60b)/
{
	printf("%d write-open %d %s %x %s\n", walltimestamp / 1000000000, pid, execname, arg1, copyinstr(arg0));
}

syscall::openat:entry, syscall::openat_nocancel:entry
/(execname == "spwn-next" || tracked[pid]) && (arg2 & 0x60b)/
{
	printf("%d write-openat %d %s %x %d %s\n", walltimestamp / 1000000000, pid, execname, arg2, (int)arg0, copyinstr(arg1));
}

syscall::rename:entry, syscall::unlink:entry, syscall::mkdir:entry, syscall::rmdir:entry, syscall::link:entry, syscall::symlink:entry, syscall::chmod:entry, syscall::truncate:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %s\n", walltimestamp / 1000000000, probefunc, pid, execname, copyinstr(arg0));
}

syscall::renameat:entry, syscall::unlinkat:entry, syscall::mkdirat:entry, syscall::fchmodat:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg0, copyinstr(arg1));
}

syscall::bind:entry, syscall::listen:entry, syscall::connect:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname);
}
