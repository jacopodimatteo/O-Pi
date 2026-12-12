import type { Message, MessagePart } from '../../shared/app';

/** Turns the updates of the Agent Client Protocol into the messages that the window shows. */

const CONTEXT = /\s*<o-pi-kontext>[\s\S]*?<\/o-pi-kontext>\s*/g;
// goose stores its own error reports in the chat. The window shows them in German instead, and only once.
const STORED_ERROR = /^(Ran into this error:|Network error:)[\s\S]*(Please retry|Please resend)/;

const STEP_LABELS: Record<string, string> = {
  table_read: 'Tabelle lesen',
  table_write: 'Tabelle schreiben',
  table_format: 'Tabelle gestalten',
  table_show: 'Tabelle zeigen',
  table_undo: 'Änderung zurücknehmen',
  shell: 'Am Computer arbeiten',
  write: 'Datei schreiben',
  edit: 'Datei ändern',
  tree: 'Ordner ansehen',
  read_image: 'Bild ansehen',
  load_skill: 'Anleitung lesen',
};

export interface Update {
  sessionUpdate: string;
  content?: unknown;
  messageId?: string | null;
  toolCallId?: string;
  title?: string | null;
  rawInput?: unknown;
  status?: string | null;
  _meta?: { goose?: { toolCall?: { toolName?: string } } } | null;
}

export function withContext(text: string, context: string | null): string {
  return context ? `${text}\n\n<o-pi-kontext>${context}</o-pi-kontext>` : text;
}

export function addUserMessage(messages: Message[], id: string, text: string): void {
  const last = messages.at(-1);
  const isRetry = last?.role === 'user' && textOf(last) === text;
  if (!isRetry) messages.push({ id, role: 'user', parts: [{ type: 'text', text }] });
}

export function textOf(message: Message): string {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n\n');
}

/** Applies one update. `replay` is true while a stored chat is loaded again. */
export function applyUpdate(messages: Message[], update: Update, replay: boolean): void {
  switch (update.sessionUpdate) {
    case 'user_message_chunk': {
      const text = contentText(update.content).replace(CONTEXT, '');
      if (replay && text.trim())
        addUserMessage(messages, update.messageId ?? crypto.randomUUID(), text.trim());
      return;
    }
    case 'agent_message_chunk': {
      const text = contentText(update.content);
      if (!text || (replay && STORED_ERROR.test(text))) return;
      const { parts } = assistantMessage(messages, update.messageId);
      const last = parts.at(-1);
      if (last?.type === 'text') last.text += text;
      else parts.push({ type: 'text', text });
      return;
    }
    case 'tool_call': {
      const name = (update._meta?.goose?.toolCall?.toolName ?? update.title ?? '').split('__').at(-1)!;
      assistantMessage(messages, undefined).parts.push({
        type: 'step',
        id: update.toolCallId!,
        label: STEP_LABELS[name] ?? 'Werkzeug benutzen',
        detail: stepDetail(update.rawInput),
        status: 'running',
      });
      return;
    }
    case 'tool_call_update': {
      const step = messages
        .flatMap((message) => message.parts)
        .findLast((part) => part.type === 'step' && part.id === update.toolCallId);
      if (step?.type !== 'step') return;
      if (update.status === 'completed') step.status = 'done';
      if (update.status === 'failed') {
        step.status = 'failed';
        step.detail = [step.detail, contentText(update.content)].filter(Boolean).join('\n\n');
      }
    }
  }
}

/** Ends a turn: nothing is still running, and goose's English error report disappears. */
export function finishTurn(messages: Message[], errorText?: string): void {
  const last = messages.at(-1);
  if (last?.role !== 'assistant') return;
  for (const part of last.parts)
    if (part.type === 'step' && part.status === 'running') part.status = 'failed';
  if (errorText) {
    last.parts = last.parts.flatMap((part): MessagePart[] => {
      if (part.type !== 'text' || !part.text.includes(errorText.trim())) return [part];
      const text = part.text.replace(errorText.trim(), '').trim();
      return text ? [{ type: 'text', text }] : [];
    });
  }
  if (last.parts.length === 0) messages.pop();
}

function assistantMessage(messages: Message[], id: string | null | undefined): Message {
  const last = messages.at(-1);
  if (last?.role === 'assistant') return last;
  const message: Message = { id: id ?? crypto.randomUUID(), role: 'assistant', parts: [] };
  messages.push(message);
  return message;
}

function contentText(content: unknown): string {
  if (Array.isArray(content)) return content.map(contentText).filter(Boolean).join('\n');
  if (typeof content !== 'object' || content === null) return '';
  const block = content as { type?: string; text?: string; content?: unknown };
  return block.type === 'text' ? (block.text ?? '') : contentText(block.content);
}

function stepDetail(input: unknown): string {
  if (typeof input !== 'object' || input === null) return '';
  const { command, path, sheet, range, ranges } = input as Record<string, unknown>;
  if (typeof command === 'string') return command;
  return [path, sheet, range ?? (Array.isArray(ranges) ? ranges.join(', ') : undefined)]
    .filter((part) => typeof part === 'string')
    .join(' · ');
}
