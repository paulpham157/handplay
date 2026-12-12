#!/usr/bin/env python3
"""Serve the repository root for the Playwright tests.

Python's http.server listens with a queue of five and speaks HTTP/1.0, so a
page that asks for many modules at once loses connections. This server keeps
a long queue and a thread per request, and it serves the repository root no
matter which directory it is started from.
"""

from __future__ import annotations

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
PORT = 4173


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    allow_reuse_address = True


def main() -> None:
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    server = Server((HOST, PORT), handler)
    server.serve_forever()


if __name__ == "__main__":
    main()
