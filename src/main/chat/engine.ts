import { spawn, type ChildProcess } from 'node:child_process';
import { delimiter } from 'node:path';
import { Readable, Writable } from 'node:stream';
import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type ClientContext,
} from '@agentclientprotocol/sdk/unstable';
import { writePrompts } from './prompts';
import type { Update } from './transcript';

/** Runs goose as a child process and speaks the Agent Client Protocol with it over its standard input and output. */

const MODEL = 'gemini-4-hydrogen';

export interface EngineOptions {
  binary: string;
  /** Holds goose's settings and its stored chats. */
  folder: string;
  workFolder: string;
  /** Programs that the assistant may call, such as uv. */
  toolFolder: string | null;
  apiKey: () => string | null;
  toolServer: (key: string) => { url: string; token: string };
  onUpdate: (sessionId: string, update: Update) => void;
  /** goose ended without being asked to. */
  onExit: () => void;
}

export interface StoredChat {
  sessionId: string;
  title?: string | null;
  updatedAt?: string | null;
}

interface Connection {
  agent: ClientContext;
  process: ChildProcess;
}

export class Engine {
  private connection: Promise<Connection> | null = null;

  constructor(private options: EngineOptions) {}

  private connect(): Promise<Connection> {
    this.connection ??= this.start().catch((error: unknown) => {
      this.connection = null;
      throw error;
    });
    return this.connection;
  }

  private async start(): Promise<Connection> {
    const { binary, folder, workFolder, toolFolder, apiKey, onUpdate, onExit } = this.options;
    await writePrompts(folder);
    const environment: NodeJS.ProcessEnv = { ...process.env };
    for (const name of Object.keys(environment))
      if (/^(GOOSE_|O_PI_|ELECTRON_)/.test(name)) delete environment[name];
    // Windows calls it "Path". A second variable with other capitals would be ignored there.
    const pathName = Object.keys(environment).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
    if (toolFolder)
      environment[pathName] = [toolFolder, environment[pathName]].filter(Boolean).join(delimiter);
    const child = spawn(binary, ['acp'], {
      cwd: workFolder,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
      env: {
        ...environment,
        GOOSE_PATH_ROOT: folder,
        GOOSE_DISABLE_KEYRING: '1',
        GOOSE_TELEMETRY_ENABLED: 'false',
        GOOSE_PROVIDER: 'google',
        GOOSE_MODEL: MODEL,
        GOOSE_MODE: 'auto',
        GOOGLE_API_KEY: apiKey() ?? 'missing',
        ...(process.env.O_PI_GEMINI_URL && { GOOGLE_HOST: process.env.O_PI_GEMINI_URL }),
      },
    });
    const ended = new Promise<never>((_, reject) => {
      child.once('error', reject);
      child.once('exit', () => reject(new Error('goose ended.')));
    });
    ended.catch(() => {
      // Closed on purpose: `stop` has already cleared the connection.
      if (this.connection === null) return;
      this.connection = null;
      onExit();
    });
    const { agent } = client({ name: 'o-pi' })
      .onRequest(methods.client.session.requestPermission, () => ({ outcome: { outcome: 'cancelled' } }))
      .onNotification(methods.client.session.update, ({ params }) => {
        onUpdate(params.sessionId, params.update as Update);
      })
      .connect(
        ndJsonStream(
          Writable.toWeb(child.stdin!),
          Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>,
        ),
      );
    await Promise.race([
      ended,
      agent.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {},
        clientInfo: { name: 'o-pi', version: '2' },
      }),
    ]);
    return { agent, process: child };
  }

  private tools(key: string) {
    const { url, token } = this.options.toolServer(key);
    return {
      type: 'http' as const,
      name: 'tabellen',
      url,
      headers: [{ name: 'Authorization', value: `Bearer ${token}` }],
    };
  }

  async list(): Promise<StoredChat[]> {
    const { agent } = await this.connect();
    const chats: StoredChat[] = [];
    let cursor: string | null | undefined;
    do {
      const page = await agent.request(methods.agent.session.list, {
        ...(cursor && { cursor }),
        _meta: { types: ['user', 'acp'] },
      });
      chats.push(...page.sessions);
      cursor = page.nextCursor;
    } while (cursor);
    return chats;
  }

  /** `toolKey` tells the table tools which chat they work for. */
  async create(toolKey: string): Promise<string> {
    const { agent } = await this.connect();
    const { sessionId } = await agent.request(methods.agent.session.new, {
      cwd: this.options.workFolder,
      mcpServers: [],
      _meta: {
        client: 'o-pi',
        enabledExtensions: [
          { type: 'builtin', name: 'developer' },
          { type: 'mcp', server: this.tools(toolKey) },
        ],
      },
    });
    return sessionId;
  }

  /** Loads a stored chat. goose repeats all its messages as updates before this returns. */
  async load(sessionId: string, toolKey: string): Promise<void> {
    const { agent } = await this.connect();
    await agent.request(methods.agent.session.load, {
      sessionId,
      cwd: this.options.workFolder,
      mcpServers: [this.tools(toolKey)],
    });
  }

  async prompt(sessionId: string, text: string): Promise<void> {
    const { agent } = await this.connect();
    await agent.request(methods.agent.session.prompt, { sessionId, prompt: [{ type: 'text', text }] });
  }

  async cancel(sessionId: string): Promise<void> {
    const { agent } = await this.connect();
    await agent.notify(methods.agent.session.cancel, { sessionId });
  }

  async remove(sessionId: string): Promise<void> {
    const { agent } = await this.connect();
    await agent.request(methods.agent.session.delete, { sessionId });
  }

  async stop(): Promise<void> {
    const connection = this.connection;
    this.connection = null;
    const running = await connection?.catch(() => null);
    running?.process.kill();
  }
}
