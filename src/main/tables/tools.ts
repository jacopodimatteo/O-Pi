import { randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import type { TableDesk } from './desk';
import { columnName, parseCell, shiftFormula } from '../../shared/refs';

/** Offers the spreadsheet panel to goose as tools. Only this computer can reach them, and only with the token. */

const MAX_READ_CELLS = 3000;
const MAX_REQUEST_BYTES = 32 * 1024 * 1024;

const INSTRUCTIONS =
  'Work with Excel workbooks (.xlsx, .xlsm). Whatever these tools read or change is shown to him in the panel beside the chat.';

const path = z.string().describe('Path of the workbook. A bare file name means his documents folder.');
const sheet = z.string().optional().describe('Sheet name. Default: the first sheet.');

export interface ToolServer {
  url: (key: string) => string;
  token: string;
  close: () => void;
}

export async function startToolServer(
  desk: TableDesk,
  chatOf: (key: string) => string | undefined,
): Promise<ToolServer> {
  const token = randomBytes(32).toString('hex');
  const server = http.createServer((request, response) => {
    void (async () => {
      const chat = chatOf(request.url?.split('/mcp/')[1] ?? '');
      if (request.headers.authorization !== `Bearer ${token}` || !chat) {
        response.writeHead(401).end();
        return;
      }
      const body = request.method === 'POST' ? await readJson(request) : undefined;
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      const tools = tableTools(desk, chat);
      response.on('close', () => void tools.close());
      await tools.connect(transport);
      await transport.handleRequest(request, response, body);
    })().catch(() => {
      if (!response.headersSent) response.writeHead(400);
      response.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    token,
    url: (key) => `http://127.0.0.1:${port}/mcp/${key}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

async function readJson(request: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) throw new Error('too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function tableTools(desk: TableDesk, chat: string): McpServer {
  const server = new McpServer({ name: 'tabellen', version: '1.0.0' }, { instructions: INSTRUCTIONS });
  const answer = async (work: () => Promise<unknown>) => {
    try {
      const result = await work();
      return {
        content: [
          { type: 'text' as const, text: typeof result === 'string' ? result : JSON.stringify(result) },
        ],
      };
    } catch (error) {
      const text =
        (error as NodeJS.ErrnoException).code === 'ENOENT'
          ? 'This file does not exist.'
          : String((error as Error).message);
      return { isError: true, content: [{ type: 'text' as const, text }] };
    }
  };

  server.registerTool(
    'table_read',
    {
      description:
        'Read a sheet: calculated values by row, plus the formulas. Formulas of the same pattern are listed once for the whole range.',
      inputSchema: {
        path,
        sheet,
        range: z.string().optional().describe('For example A1:D20. Default: everything.'),
      },
      annotations: { readOnlyHint: true },
    },
    (input) => answer(async () => summarise(await desk.read(chat, input.path, input.sheet, input.range))),
  );

  server.registerTool(
    'table_write',
    {
      description:
        'Write cells. Creates the workbook or the sheet if needed and saves at once. Returns formula errors. ' +
        'Formulas use English function names and commas: "=SUM(A1:A3)". Prefer formulas to calculated constants. ' +
        'Dates are "YYYY-MM-DD". Excel keeps only 15 digits of a number, so write longer exact integers as text.',
      inputSchema: {
        path,
        sheet,
        cells: z
          .array(
            z.object({
              at: z.string().describe('Top left cell, for example A1'),
              rows: z
                .array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])))
                .describe('null empties a cell'),
            }),
          )
          .default([]),
        fill: z
          .array(
            z.object({
              range: z.string().describe('For example C2:C100'),
              formula: z
                .string()
                .describe('Formula of the first cell. The others follow as when filling down in Excel.'),
            }),
          )
          .default([]),
      },
    },
    (input) => answer(() => desk.write(chat, input.path, input.sheet, input.cells, input.fill)),
  );

  const color = z
    .string()
    .regex(/^#?[0-9a-fA-F]{6}$/)
    .transform((value) => value.replace('#', ''))
    .optional()
    .describe('RRGGBB');
  server.registerTool(
    'table_format',
    {
      description: 'Change how cells look. Only the given properties change.',
      inputSchema: {
        path,
        sheet,
        ranges: z.array(z.string()).min(1),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        text_color: color,
        fill_color: color,
        number_format: z
          .string()
          .optional()
          .describe('Excel format code in English notation, for example #,##0.00 or 0.0%'),
        align: z.enum(['left', 'center', 'right']).optional(),
        wrap: z.boolean().optional(),
        column_width: z.number().min(1).max(255).optional().describe('In characters'),
      },
    },
    ({ path: file, sheet: name, ranges, column_width, text_color, fill_color, number_format, ...rest }) =>
      answer(async () => {
        const format = {
          ...rest,
          ...(text_color && { textColor: text_color }),
          ...(fill_color && { fillColor: fill_color }),
          ...(number_format && { numberFormat: number_format }),
        };
        await desk.format(chat, file, name, ranges, format, column_width);
        return 'Done.';
      }),
  );

  server.registerTool(
    'table_show',
    {
      description:
        'Open a workbook in the panel beside the chat and highlight the cells you are talking about.',
      inputSchema: { path, sheet, range: z.string().optional() },
    },
    (input) =>
      answer(async () => {
        await desk.show(chat, input.path, input.sheet, input.range);
        return 'Shown.';
      }),
  );

  server.registerTool(
    'table_undo',
    { description: 'Take back the last change made to a workbook with these tools.', inputSchema: { path } },
    (input) =>
      answer(async () => {
        await desk.undo(chat, input.path);
        return 'The workbook is as it was before the last change.';
      }),
  );
  return server;
}

/** Rows as lists and formulas as patterns, which needs far fewer tokens than one entry per cell. */
export function summarise(result: Awaited<ReturnType<TableDesk['read']>>) {
  const { cells, ...info } = result;
  const shown = cells.slice(0, MAX_READ_CELLS);
  const rows: Record<string, Record<string, unknown>> = {};
  const formulas: { top: string; bottom: string; formula: string }[] = [];
  const lastInColumn = new Map<number, (typeof formulas)[number]>();
  for (const { cell, value, formula } of shown) {
    const ref = parseCell(cell);
    (rows[ref.row] ??= {})[columnName(ref.col)] = value;
    if (!formula) continue;
    const above = lastInColumn.get(ref.col);
    if (above && parseCell(above.bottom).row === ref.row - 1) {
      const distance = ref.row - parseCell(above.top).row;
      if (shiftFormula(above.formula, distance, 0) === formula) {
        above.bottom = cell;
        continue;
      }
    }
    const entry = { top: cell, bottom: cell, formula };
    formulas.push(entry);
    lastInColumn.set(ref.col, entry);
  }
  return {
    ...info,
    rows,
    formulas: Object.fromEntries(
      formulas.map(({ top, bottom, formula }) => [top === bottom ? top : `${top}:${bottom}`, formula]),
    ),
    ...(cells.length > shown.length && {
      note: `Only the first ${MAX_READ_CELLS} of ${cells.length} filled cells. Use range for the others.`,
    }),
  };
}
