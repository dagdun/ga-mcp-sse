import 'dotenv/config';
import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { registerAdminTools } from './tools/admin.js';
import { registerReportingTools } from './tools/reporting.js';
import {
  clientsVersion,
  closeClients,
} from './utils/clients.js';

const server = new McpServer({
  name: 'analytics-mcp-node',
  version: clientsVersion,
});

registerAdminTools(server);
registerReportingTools(server);

const app = express();
app.use(express.json({ limit: '2mb' }));

const transports = new Map();
const defaultPropertyId = process.env.GA_DEFAULT_PROPERTY_ID ?? null;
const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS ?? null;
const bearerToken = process.env.MCP_BEARER_TOKEN?.trim();

app.use((req, res, next) => {
  if (!bearerToken || req.path === '/healthz') {
    next();
    return;
  }
  const authHeader = req.get('authorization') ?? '';
  const expectedValue = `Bearer ${bearerToken}`;
  if (authHeader !== expectedValue) {
    res.status(401).json({
      error: 'Unauthorized',
      message:
        'Missing or invalid Authorization header. Supply Bearer token configured in MCP_BEARER_TOKEN.',
    });
    return;
  }
  next();
});

app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/sse', async (_req, res) => {
  const transport = new SSEServerTransport('/messages', res);
  transports.set(transport.sessionId, transport);

  res.on('close', () => {
    transports.delete(transport.sessionId);
    transport.close().catch(() => {
      /* suppress transport close errors */
    });
  });

  server
    .connect(transport)
    .catch((error) => {
      console.error('SSE transport error:', error);
      if (!res.headersSent) {
        res.status(500).end();
      }
    });
});

app.post('/messages', async (req, res) => {
  const sessionId = req.query.sessionId;
  if (!sessionId || !transports.has(sessionId)) {
    res.status(400).json({
      error: 'Missing or invalid sessionId. Use the value returned from the /sse endpoint.',
    });
    return;
  }

  const transport = transports.get(sessionId);
  try {
    await transport.handlePostMessage(req, res, req.body);
  } catch (error) {
    console.error('Error handling SSE message:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/search', (req, res) => {
  const { query = '' } = req.body ?? {};
  res.json({
    query,
    results: [],
    message: 'Search endpoint stub – replace with ChatGPT integration logic.',
    defaultPropertyId,
  });
});

app.post('/fetch', (req, res) => {
  const { resources = [] } = req.body ?? {};
  res.json({
    resources,
    data: {},
    message: 'Fetch endpoint stub – replace with ChatGPT integration logic.',
    credentialsConfigured: Boolean(credentialsPath),
  });
});

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const host = process.env.HOST ?? '127.0.0.1';

const httpServer = app.listen(port, host, () => {
  console.log(
    `Google Analytics MCP (Node, SSE) running at http://${host}:${port}/sse`,
  );
}).on('error', (error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);
  httpServer.close(() => {
    closeClients();
    process.exit(0);
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
