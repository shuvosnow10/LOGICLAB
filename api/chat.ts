import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleChatRequest } from '../src/server/chatHandler.js';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleChatRequest(req, res);
}
