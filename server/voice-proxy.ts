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
      // Check authentication and origin
      const cookies = request.headers.cookie || '';
      const origin = request.headers.origin;
      
      if (!cookies.includes('connect.sid')) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      
      // Basic origin check for development
      if (origin && !origin.includes(request.headers.host || '')) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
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
    
    // Check if API key is configured
    if (!process.env.OPENAI_API_KEY) {
      console.error('OPENAI_API_KEY not configured');
      clientWs.send(JSON.stringify({
        type: 'error',
        error: {
          message: 'OpenAI API key not configured on server',
        },
      }));
      clientWs.close(1008, 'API key not configured');
      return;
    }
    
    // Connect to OpenAI Realtime API with required model parameter
    const openaiWs = new WebSocket('wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01', {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1',
      },
    });

    // Forward messages from client to OpenAI
    clientWs.on('message', (data) => {
      try {
        const message = data.toString();
        if (openaiWs.readyState === WebSocket.OPEN) {
          openaiWs.send(message);
        } else {
          console.log('OpenAI WebSocket not ready, queuing message');
        }
      } catch (error) {
        console.error('Error forwarding message to OpenAI:', error);
      }
    });

    // Forward messages from OpenAI to client
    openaiWs.on('message', (data) => {
      try {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(data);
        }
      } catch (error) {
        console.error('Error forwarding message to client:', error);
      }
    });

    // Handle errors
    openaiWs.on('error', (error) => {
      console.error('OpenAI WebSocket error:', error);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({
          type: 'error',
          error: {
            message: 'OpenAI connection error',
            details: error.message,
          },
        }));
      }
      clientWs.close(1011, 'OpenAI connection error');
    });

    clientWs.on('error', (error) => {
      console.error('Client WebSocket error:', error);
      openaiWs.close();
    });

    // Clean up on disconnect
    clientWs.on('close', () => {
      console.log('Voice assistant client disconnected');
      if (openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.close();
      }
    });

    openaiWs.on('close', (code, reason) => {
      console.log(`OpenAI WebSocket closed: ${code} ${reason}`);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    });

    // Handle OpenAI connection open
    openaiWs.on('open', () => {
      console.log('Connected to OpenAI Realtime API');
      
      // Notify client that connection is ready
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({
          type: 'server.connected',
          message: 'Connected to OpenAI Realtime API',
        }));
      }
    });
  });

  return wss;
}