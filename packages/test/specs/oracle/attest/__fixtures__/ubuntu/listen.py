"""Listen at one address and port of the container, and answer HTTP with one status, or hold what it takes unanswered.

It returns once the port listens, and a child of it goes on answering.
"""
import os
import socket
import sys

address, port, status = sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else ""
family = socket.AF_INET6 if ":" in address else socket.AF_INET
listener = socket.socket(family, socket.SOCK_STREAM)
listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
listener.bind((address, port))
listener.listen(4096)
if os.fork():
    os._exit(0)
os.setsid()
quiet = os.open(os.devnull, os.O_RDWR)
for stream in range(3):
    os.dup2(quiet, stream)
held = []
while True:
    taken, _ = listener.accept()
    if not status:
        held.append(taken)
    else:
        taken.recv(65536)
        taken.sendall(f"HTTP/1.1 {status} Said\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".encode())
        taken.close()
