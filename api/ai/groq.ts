import type { IncomingMessage, ServerResponse } from 'http';
import { handleGroqChatRequest } from '../../Backend/server/groqServerMiddleware.js';

// Disable Vercel's body parser so the existing streaming handler works
export const config = { api: { bodyParser: false } };

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.writeHead(204);
    res.end();
    return;
  }

  handleGroqChatRequest(req, res);
}
