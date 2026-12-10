// Optional loopback-only TCP TURN for browsers whose policy disables direct UDP.
// The test runner supplies a fresh credential. This process only exists during the test.
import { pathToFileURL } from 'node:url';
const { createServer } = await import(pathToFileURL(process.argv[2]));
const relay = createServer({
  auth: {
    mechanism: 'long-term',
    realm: 'localhost',
    credentials: { tester: process.env.STITCH_TEST_KEY },
  },
  relay: { ip: '127.0.0.1', externalIp: '127.0.0.1' },
  allowLoopback: true,
});
relay.listen({ address: '127.0.0.1', port: Number(process.argv[3]), transport: 'tcp' });
