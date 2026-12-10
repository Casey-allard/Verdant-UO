#!/usr/bin/env python3
"""Small, ephemeral ntfy-compatible signaling service for the Verdant game."""

import argparse
import asyncio
import json
import re
import ssl
import time
from collections import defaultdict

from aiohttp import web

TOPIC = re.compile(
    r'^syntra-sig-(?:verdant-uo-greyhaven-v2|vuo2-[a-f0-9]{40}|vuo2-room-[a-z0-9-]{1,40})$'
)
MAX_FRAME = 4096
MAX_CLIENTS = 64


def create_app(origins):
    clients = defaultdict(set)
    traffic = {}
    origins = frozenset(origins)

    def cors(request):
        origin = request.headers.get('Origin')
        if origin not in origins:
            raise web.HTTPForbidden(text='Origin is not enabled for this rendezvous.')
        return {
            'Access-Control-Allow-Origin': origin,
            'Vary': 'Origin',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Cache, Content-Type',
            'Access-Control-Max-Age': '3600',
        }

    def topic_for(request):
        topic = request.match_info['topic']
        if not TOPIC.fullmatch(topic):
            raise web.HTTPNotFound()
        return topic

    async def options(request):
        topic_for(request)
        return web.Response(status=204, headers=cors(request))

    async def subscribe(request):
        headers = cors(request)
        topic = topic_for(request)
        if sum(map(len, clients.values())) >= MAX_CLIENTS or len(clients.get(topic, ())) >= 24:
            raise web.HTTPTooManyRequests(headers=headers)
        socket = web.WebSocketResponse(heartbeat=30, max_msg_size=MAX_FRAME, compress=False)
        socket.headers.update(headers)
        await socket.prepare(request)
        clients[topic].add(socket)
        try:
            # Signaling is published using a bounded HTTP POST. Subscriptions
            # receive messages only; the endpoint never relays game traffic.
            async for _ in socket:
                await socket.close(code=1003, message=b'Use HTTP for publishing.')
        finally:
            clients[topic].discard(socket)
            if not clients[topic]:
                del clients[topic]
        return socket

    async def publish(request):
        headers = cors(request)
        topic = topic_for(request)
        now = time.monotonic()
        if len(traffic) >= 256:
            for addr, entry in list(traffic.items()):
                if now - entry[0] >= 60:
                    del traffic[addr]
        addr = request.remote or ''
        if addr not in traffic and len(traffic) >= 256:
            raise web.HTTPTooManyRequests(headers=headers)
        start, count = traffic.get(addr, (now, 0))
        if now - start >= 60:
            start, count = now, 0
        if count >= 1200:
            raise web.HTTPTooManyRequests(headers=headers)
        traffic[addr] = (start, count + 1)
        raw = await request.read()
        if not raw or len(raw) > MAX_FRAME:
            raise web.HTTPBadRequest(headers=headers, text='Invalid frame length.')
        try:
            frame = raw.decode()
            shape = json.loads(frame)
            if not isinstance(shape, dict) or shape.get('p') != 'signal':
                raise ValueError
        except (UnicodeError, ValueError):
            raise web.HTTPBadRequest(headers=headers, text='Expected a Stitch signal frame.')
        event = json.dumps({'event': 'message', 'topic': topic, 'message': frame}, separators=(',', ':'))

        async def deliver(socket):
            try:
                await asyncio.wait_for(socket.send_str(event), timeout=2)
            except (TimeoutError, ConnectionError):
                await socket.close()

        await asyncio.gather(*(deliver(s) for s in tuple(clients.get(topic, ()))))
        return web.json_response({'event': 'message', 'topic': topic}, headers=headers)

    app = web.Application(client_max_size=MAX_FRAME + 1)

    async def shutdown(_app):
        active = [socket for group in clients.values() for socket in group]
        await asyncio.gather(*(s.close(code=1001, message=b'Server stopping.') for s in active))

    app.on_shutdown.append(shutdown)
    app.router.add_options('/{topic}', options)
    app.router.add_post('/{topic}', publish)
    app.router.add_get('/{topic}/ws', subscribe)
    return app


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bind', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=2586)
    parser.add_argument(
        '--origin',
        action='append',
        required=True,
        help='Allowed browser origin, e.g. https://casey-allard.github.io',
    )
    parser.add_argument('--cert', help='TLS certificate chain file')
    parser.add_argument('--key', help='TLS private key file')
    args = parser.parse_args()
    tls = None
    if args.cert or args.key:
        if not (args.cert and args.key):
            parser.error('Supply both --cert and --key.')
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(args.cert, args.key)
    web.run_app(
        create_app(args.origin), host=args.bind, port=args.port, ssl_context=tls, access_log=None
    )
