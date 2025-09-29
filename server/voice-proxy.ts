import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { parse } from 'url';

// OpenAI Realtime API WebSocket proxy
export function setupVoiceProxy(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  // Handle upgrade requests for voice assistant
  server.on('upgrade', (request, socket, head) => {
    const pathname = parse(request.url || '').pathname;
    
    if (pathname === '/api/voice/realtime') {
      // Check authentication
      const cookies = request.headers.cookie || '';
      if (!cookies.includes('connect.sid')) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    console.log('Voice assistant WebSocket client connected');
    
    // Connect to OpenAI Realtime API
    const openaiWs = new WebSocket('wss://api.openai.com/v1/realtime', {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1',
      },
    });

    // Forward messages from client to OpenAI
    clientWs.on('message', (data) => {
      if (openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.send(data);
      }
    });

    // Forward messages from OpenAI to client
    openaiWs.on('message', (data) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(data);
      }
    });

    // Handle errors
    openaiWs.on('error', (error) => {
      console.error('OpenAI WebSocket error:', error);
      clientWs.close(1011, 'OpenAI connection error');
    });

    clientWs.on('error', (error) => {
      console.error('Client WebSocket error:', error);
      openaiWs.close();
    });

    // Clean up on disconnect
    clientWs.on('close', () => {
      console.log('Voice assistant client disconnected');
      openaiWs.close();
    });

    openaiWs.on('close', () => {
      clientWs.close();
    });

    // Handle OpenAI connection open
    openaiWs.on('open', () => {
      console.log('Connected to OpenAI Realtime API');
    });
  });

  return wss;
}