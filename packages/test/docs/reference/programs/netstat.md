# netstat

`netstat -ib`, a Mac's interfaces with the bytes each moved since the Mac started, as far as a case has said it: the loopback, then one interface whose bytes received are what the state reports received, each with its row of the link and its row of an address. Every other count is a constant the state does not hold. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `netstat -ib`: compared by its shape on macos

## Cases

### received

the bytes each interface of a Mac received, a row for the link and one per address

Case file: `programs/netstat/cases/received.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `netstat -ib`, which answers exit 0.

Standard output:

```text
Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll
lo0        16384 <Link#1>                          4000     0     512000     4000     0     512000     0
lo0        16384 127           localhost           4000     -     512000     4000     -     512000     -
en0        1500  <Link#11>   3c:22:fb:00:00:01   900000     0 1073741824   300000     0   41943040     0
en0        1500  192.168.1     192.168.1.20      900000     - 1073741824   300000     -   41943040     -
```

Status:

- macos: pending, no real run attested it
