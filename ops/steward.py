#!/usr/bin/env python3
"""Run a pinned, persistent Verdant realm in an operator-owned Chromium profile."""

import argparse
import asyncio
import functools
import hashlib
import json
import os
import re
import shutil
import signal
import sys
import tempfile
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PAGES = 'https://casey-allard.github.io/Verdant-UO/'
MAX_ARCHIVE = 2 * 1024 * 1024
KAPPA = re.compile(r'^sha256:[a-f0-9]{64}$')


def canonical(record):
    return json.dumps(
        record, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False
    ).encode()


def valid_record(record):
    return (
        isinstance(record, dict)
        and type(record.get('v')) is int
        and record['v'] == 1
        and type(record.get('revision')) is int
        and record['revision'] >= 1
        and isinstance(record.get('steward'), str)
        and KAPPA.fullmatch(record['steward'])
        and isinstance(record.get('world'), dict)
        and isinstance(record.get('chronicle'), dict)
    )


def write_atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
        tmp.flush()
        os.fsync(tmp.fileno())
        temporary = Path(tmp.name)
    try:
        os.replace(temporary, path)
        fd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        temporary.unlink(missing_ok=True)


class Archive:
    def __init__(self, directory):
        self.directory = Path(directory)
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.paths = [self.directory / 'realm-a.json', self.directory / 'realm-b.json']
        self.current = self.recover()

    def recover(self):
        candidates = []
        for path in self.paths:
            if not path.exists():
                continue
            try:
                if path.stat().st_size > MAX_ARCHIVE:
                    raise ValueError('excessive size')
                wrapper = json.loads(path.read_bytes())
                record = wrapper['record']
                if wrapper['sha256'] != hashlib.sha256(canonical(record)).hexdigest():
                    raise ValueError('checksum mismatch')
                if not valid_record(record):
                    raise ValueError('malformed archive')
                candidates.append((record['revision'], wrapper['sha256'], record))
            except (ValueError, KeyError, TypeError) as error:
                print(f'Ignoring damaged archive {path.name}: {error}', file=sys.stderr, flush=True)
        if not candidates:
            if any(path.exists() for path in self.paths):
                raise ValueError('Both realm archives are damaged. Restore a backup before hosting.')
            return None
        if len({c[2]['steward'] for c in candidates}) != 1:
            raise ValueError('Conflicting steward identities in the archive copies.')
        candidates.sort(key=lambda c: c[0], reverse=True)
        if (
            len(candidates) == 2
            and candidates[0][0] == candidates[1][0]
            and candidates[0][1] != candidates[1][1]
        ):
            raise ValueError('Archive copies disagree at the same revision. Restore a backup.')
        return candidates[0][2]

    def load(self, identity):
        if not KAPPA.fullmatch(identity) or (self.current and self.current['steward'] != identity):
            raise ValueError(
                'The browser profile does not hold the Prism device for this archive. Use its original profile and port.'
            )
        return self.current

    def commit(self, record):
        if not valid_record(record):
            raise ValueError('Malformed record from world simulation.')
        self.load(record['steward'])
        if record['revision'] != (self.current['revision'] if self.current else 0) + 1:
            raise ValueError('Out-of-order world revision.')
        encoded = canonical(record)
        data = canonical({'sha256': hashlib.sha256(encoded).hexdigest(), 'record': record})
        if len(data) > MAX_ARCHIVE:
            raise ValueError('The world archive exceeds the supported disk limit.')
        # A commit is acknowledged only after two durable replacements. A restart
        # can select the newest valid copy after interruption between writes.
        for path in self.paths:
            write_atomic(path, data)
        self.current = record


@contextmanager
def own_directory(directory):
    import fcntl

    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (directory / 'operator.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise RuntimeError('Another steward is already using this data directory.') from error
        yield


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def static_site(port):
    httpd = ThreadingHTTPServer(('127.0.0.1', port), functools.partial(StaticHandler, directory=ROOT))
    thread = Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        yield f'http://127.0.0.1:{httpd.server_port}'
    finally:
        httpd.shutdown()
        httpd.server_close()


async def attach(context, origin, archive, *, network=None, report=None):
    page = await context.new_page()
    expected = origin + '/ops/steward.html'

    def trusted(source):
        if source['frame'] != page.main_frame or source['frame'].url != expected:
            raise ValueError('Unexpected steward page.')

    async def read(source, identity):
        trusted(source)
        return archive.load(identity)

    async def write(source, record):
        trusted(source)
        await asyncio.to_thread(archive.commit, record)

    async def status(source, value):
        trusted(source)
        if report:
            report(value)

    await page.expose_binding('realmArchiveRead', read)
    await page.expose_binding('realmArchiveWrite', write)
    await page.expose_binding('realmHostStatus', status)
    await page.goto(expected)
    identity = await page.evaluate(
        """async options => {
      const {openSteward}=await import('../src/steward.js');
      window.realmHost=await openSteward({load:window.realmArchiveRead,save:window.realmArchiveWrite,
        network:options,onStatus:s=>{document.querySelector('#status').textContent=s.detail;window.realmHostStatus(s);}});
      return realmHost.id;
    }""",
        network or {},
    )
    return page, identity


def invite_url(base, identity):
    u = urlsplit(base)
    if u.scheme not in ('http', 'https') or not u.netloc:
        raise ValueError('Pages URL must be an absolute http(s) URL.')
    query = dict(parse_qsl(u.query))
    query['steward'] = identity
    return urlunsplit((u.scheme, u.netloc, u.path, urlencode(query), u.fragment))


async def run(args):
    from playwright.async_api import Error as BrowserError
    from playwright.async_api import async_playwright

    directory = Path(args.data_dir).expanduser().resolve()
    if directory == ROOT or ROOT in directory.parents:
        raise ValueError('Place the private browser profile and archive outside the served checkout.')
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop.set)
    network = {'publicSignaling': not args.local_only}
    if args.discovery_url and not args.local_only:
        network['discoveryUrl'] = args.discovery_url
    if args.ice_file:
        network['iceServers'] = json.loads(Path(args.ice_file).read_text())
    with own_directory(directory), static_site(args.port) as origin:
        async with async_playwright() as pw:
            while not stop.is_set():
                # Re-read both copies before each launch, including after a browser crash.
                archive = Archive(directory)
                context = await pw.chromium.launch_persistent_context(
                    str(directory / 'profile'),
                    executable_path=args.chromium or shutil.which('chromium'),
                    headless=True,
                    args=['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
                )
                last = {}

                def status(value, observed=last):
                    observed.update(value)
                    print(value['detail'], flush=True)

                try:
                    page, prism = await attach(context, origin, archive, network=network, report=status)
                    print('Invite: ' + invite_url(args.pages_url, prism), flush=True)
                    if args.discovery_url and not args.local_only:
                        print(
                            'Players must select this shard discovery server: ' + args.discovery_url,
                            flush=True,
                        )
                    if args.initialize:
                        return
                    unreachable = 0
                    while not stop.is_set():
                        if page.is_closed():
                            break
                        info = await page.evaluate('realmHost.info()')
                        if info['failed']:
                            raise RuntimeError(
                                'Persistent write failed. Reconcile the archive or restore free disk space, then restart.'
                            )
                        # Reconnect the native signaling socket after idle outages.
                        # Existing authenticated channels remain live while occupied.
                        unreachable = (
                            unreachable + 1
                            if last.get('signaling') == 'unavailable' and not info['travellers']
                            else 0
                        )
                        if unreachable >= 12:
                            break
                        try:
                            await asyncio.wait_for(stop.wait(), timeout=5)
                        except asyncio.TimeoutError:  # noqa: UP041 -- support Python 3.10
                            pass
                    if not page.is_closed():
                        await page.evaluate('realmHost.close()')
                except BrowserError as error:
                    if not ('closed' in str(error).lower() or 'crash' in str(error).lower()):
                        raise
                    print('Browser stopped; reopening the saved realm.', file=sys.stderr, flush=True)
                finally:
                    await context.close()
                if not stop.is_set():
                    await asyncio.sleep(2)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir', default='~/.local/share/verdant-uo-steward')
    parser.add_argument(
        '--port', type=int, default=5176, help='Stable loopback origin port for this Prism device.'
    )
    parser.add_argument('--pages-url', default=DEFAULT_PAGES)
    parser.add_argument('--chromium', help='Chromium executable to use instead of automatic discovery.')
    parser.add_argument(
        '--discovery-url', help='An operator-selected ntfy-compatible HTTPS rendezvous base URL.'
    )
    parser.add_argument(
        '--ice-file', help='Private JSON file containing an RTCIceServer configuration array.'
    )
    parser.add_argument(
        '--local-only', action='store_true', help='Disable public signaling for isolated operation.'
    )
    parser.add_argument(
        '--initialize',
        action='store_true',
        help='Create or verify the identity and archive, print the invite and exit.',
    )
    try:
        asyncio.run(run(parser.parse_args()))
    except (ValueError, RuntimeError, OSError) as error:
        sys.exit(str(error))
