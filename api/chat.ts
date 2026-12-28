import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleChatRequest } from './_lib/chatHandler.js';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleChatRequest(req, res);
}
