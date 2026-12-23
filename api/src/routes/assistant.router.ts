import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { assistantTokenService } from '../services/assistant-token.service';
import { systemConfigService } from '../services/system-config.service';
import { runAssistantTool, toolsFor, type AssistantCaller } from '../services/assistant.tools';
import { getClientIp } from '../middleware/auth.middleware';
import { AppError } from '../lib/errors';
import { routeParam } from '../lib/http';
import { APP_VERSION } from '../lib/app-version';

// #997: the doors an outside AI assistant comes through. A member's assistant
// token only opens these routes, never the app's own (auth.middleware.ts takes
// sessions only), and only while the administrator leaves the access on.

/** Sets `res.locals.caller`, or answers. */
async function assistantAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!(await systemConfigService.isAssistantEnabled())) {
    res.status(403).json({ error: 'ASSISTANT_ACCESS_DISABLED' });
    return;
  }
  const header = req.headers.authorization;
  const member = header?.startsWith('Bearer ')
    ? await assistantTokenService.authenticate(header.slice(7).trim())
    : null;
  if (!member) {
    res.setHeader('WWW-Authenticate', 'Bearer');
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  res.locals.caller = { ...member, ip: getClientIp(req) } satisfies AssistantCaller;
  next();
}

const callerOf = (res: Response) => res.locals.caller as AssistantCaller;

// ─── MCP (streamable HTTP, stateless) ─────────────────────────────────────────

export const mcpRouter = Router();
mcpRouter.use(assistantAuth);

mcpRouter.post('/', async (req: Request, res: Response) => {
  const caller = callerOf(res);
  const server = new McpServer({ name: 'glou', version: APP_VERSION });
  for (const entry of toolsFor(caller)) {
    server.registerTool(
      entry.name,
      {
        description: entry.description,
        inputSchema: entry.input.shape,
        annotations: { readOnlyHint: !entry.writes, destructiveHint: false, openWorldHint: false },
      },
      async (args: unknown) => {
        try {
          const result = await runAssistantTool(entry.name, args, caller, 'mcp');
          return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
        } catch (error) {
          // A refusal is told to the assistant; anything else is a server fault.
          if (!(error instanceof AppError)) console.error(`[assistant] ${entry.name} failed:`, error);
          const text = error instanceof AppError ? `${error.code} ${JSON.stringify(error.details ?? {})}` : 'INTERNAL_ERROR';
          return { content: [{ type: 'text' as const, text }], isError: true };
        }
      },
    );
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// Stateless: no stream to open and no session to end.
mcpRouter.all('/', (_req, res) => {
  res.setHeader('Allow', 'POST');
  res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
});

// ─── HTTP API ─────────────────────────────────────────────────────────────────

export const assistantApiRouter = Router();
assistantApiRouter.use(assistantAuth);

assistantApiRouter.get('/openapi.json', (_req: Request, res: Response) => {
  const paths = Object.fromEntries(toolsFor(callerOf(res)).map((entry) => [
    `/api/assistant/v1/tools/${entry.name}`,
    {
      post: {
        operationId: entry.name,
        summary: entry.description,
        requestBody: {
          required: false,
          content: { 'application/json': { schema: z.toJSONSchema(entry.input, { io: 'input', unrepresentable: 'any' }) } },
        },
        responses: {
          200: { description: 'The result, under `data`.' },
          400: { description: 'VALIDATION_ERROR' },
          401: { description: 'UNAUTHORIZED' },
          403: { description: 'ASSISTANT_ACCESS_DISABLED or READ_ONLY_ACCOUNT' },
        },
      },
    },
  ]));
  res.json({
    openapi: '3.1.0',
    info: { title: 'Glou assistant API', version: APP_VERSION },
    components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },
    security: [{ token: [] }],
    paths,
  });
});

assistantApiRouter.post('/tools/:name', async (req: Request, res: Response) => {
  res.json({ data: await runAssistantTool(routeParam(req.params.name), req.body, callerOf(res), 'api') });
});
