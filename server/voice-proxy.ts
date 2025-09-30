import { WebSocket, WebSocketServer } from 'ws';
import { IncomingMessage } from 'http';
import { Server } from 'http';
import { storage } from './storage';
import { getRealtimeToolDefinitions } from './ai-tools';
import { parse } from 'cookie';
import signature from 'cookie-signature';

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  openaiWs?: WebSocket;
}

// Create the WebSocket server instance
const voiceWss = new WebSocketServer({ noServer: true });

// Export a function to handle voice WebSocket upgrades
export async function handleVoiceWebSocketUpgrade(request: IncomingMessage, socket: any, head: Buffer) {
  try {
    // Extract and verify session from cookies
    const cookies = parse(request.headers.cookie || '');
    const signedSessionId = cookies['connect.sid'];
    
    if (!signedSessionId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    // Verify the signed cookie
    const sessionId = signature.unsign(signedSessionId.slice(2), process.env.SESSION_SECRET!);
    if (!sessionId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    // Get user from session
    const sessionData = await new Promise<any>((resolve, reject) => {
      storage.sessionStore.get(sessionId, (err: any, session: any) => {
        if (err) reject(err);
        else resolve(session);
      });
    });
    
    if (!sessionData || !sessionData.passport?.user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    
    const userId = sessionData.passport.user;

    // Handle the WebSocket upgrade
    voiceWss.handleUpgrade(request, socket, head, (ws) => {
      const authenticatedWs = ws as AuthenticatedWebSocket;
      authenticatedWs.userId = userId;
      voiceWss.emit('connection', authenticatedWs, request);
    });
  } catch (error) {
    console.error('Voice proxy upgrade error:', error);
    socket.write('HTTP/1.1 500 Internal Server Error\r\n\r\n');
    socket.destroy();
  }
}

export function setupVoiceProxy(server: Server) {
  // Handle WebSocket connections
  voiceWss.on('connection', async (ws: AuthenticatedWebSocket) => {
    const userId = ws.userId;
    if (!userId) {
      ws.close(1008, 'User ID not found');
      return;
    }

    console.log(`Voice WebSocket connected for user: ${userId}`);
    
    // Get user's AI settings
    let aiSettings: any;
    try {
      aiSettings = await storage.getAISettings(userId);
    } catch (error) {
      console.error('Failed to get AI settings:', error);
      ws.close(1011, 'Failed to load settings');
      return;
    }

    // Connect to OpenAI Realtime API - using same model as user's working app
    const openaiUrl = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01';
    console.log('🔗 Attempting to connect to OpenAI Realtime API...');
    console.log('Using API key:', process.env.OPENAI_API_KEY ? `${process.env.OPENAI_API_KEY.substring(0, 10)}...` : 'NOT SET');
    
    const openaiWs = new WebSocket(openaiUrl, {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1'
      }
    });

    ws.openaiWs = openaiWs;

    // Handle OpenAI connection open
    openaiWs.on('open', () => {
      console.log('✅ Connected to OpenAI Realtime API - waiting for session.created from OpenAI');
      // Don't send any configuration immediately, wait for OpenAI to send session.created first
    });

    // Handle messages from OpenAI
    openaiWs.on('message', async (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        console.log('OpenAI message:', message.type, message);
        
        // Handle initial session creation
        if (message.type === 'session.created') {
          console.log('OpenAI session created - sending session.update to disable tools');
          
          // MUST disable tool_choice AND explicitly set audio format
          const sessionUpdate = {
            type: 'session.update',
            session: {
              tool_choice: 'none',  // Explicitly disable tool calling
              instructions: 'You are a helpful AI assistant. Be conversational and natural.',  // Remove function calling instruction
              input_audio_format: 'pcm16',  // Explicitly set format
              output_audio_format: 'pcm16',  // Explicitly set format
              turn_detection: {
                type: 'server_vad',
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: 200
              }
            }
          };
          
          console.log('📤 Sending session.update to disable tools:', JSON.stringify(sessionUpdate));
          openaiWs.send(JSON.stringify(sessionUpdate));
          console.log('✅ Session configured with tools disabled - ready for audio');
        }
        
        // Handle tool calls
        if (message.type === 'response.function_call_arguments.done') {
          console.log('Tool call requested:', message.name, message.arguments);
          
          try {
            // Execute the tool
          const toolName = message.name;
          const args = JSON.parse(message.arguments);
          
          // Import AI tools
          const { executeAITool } = await import('./ai-tools');
          const result = await executeAITool(toolName, args, userId);
          
          // Send result back to OpenAI
          openaiWs.send(JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'function_call_output',
              call_id: message.call_id,
              output: JSON.stringify(result)
            }
          }));
          
          // Continue the response
          openaiWs.send(JSON.stringify({
            type: 'response.create'
          }));
        } catch (error) {
          console.error('Tool execution error:', error);
          
          // Send error back to OpenAI
          openaiWs.send(JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'function_call_output',
              call_id: message.call_id,
              output: JSON.stringify({
                error: true,
                message: error instanceof Error ? error.message : 'Tool execution failed'
              })
            }
          }));
          
          // Continue the response
          openaiWs.send(JSON.stringify({
            type: 'response.create'
          }));
        }
      }
      
        // Forward other messages to client as TEXT (not Buffer)
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data.toString());
        }
      } catch (error) {
        console.error('Error processing OpenAI message:', error);
        console.error('Raw message data:', data.toString());
      }
    });

    // Handle OpenAI errors
    openaiWs.on('error', (error) => {
      console.error('❌ OpenAI WebSocket ERROR:', error);
      console.error('OpenAI WebSocket error details:', {
        message: error.message,
        stack: error.stack,
        code: (error as any).code,
        type: (error as any).type,
        errno: (error as any).errno,
        syscall: (error as any).syscall
      });
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'error',
          error: {
            message: 'OpenAI connection error',
            details: error.message
          }
        }));
      }
    });

    // Handle OpenAI WebSocket close
    openaiWs.on('close', (code, reason) => {
      console.log('OpenAI WebSocket close details:', {
        code,
        reason: reason?.toString(),
        userId,
        wsState: ws.readyState
      });
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'Voice service disconnected');
      }
    });

    // Handle messages from client
    ws.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        console.log('📤 CLIENT MESSAGE:', message.type, message);
        
        // Special handling for text messages
        if (message.type === 'conversation.item.create' && message.item?.type === 'message') {
          // Text message from user - forward to OpenAI
          console.log('📤 Forwarding text message to OpenAI');
          openaiWs.send(JSON.stringify(message));
          
          // Trigger response generation
          openaiWs.send(JSON.stringify({
            type: 'response.create'
          }));
        } else {
          // Forward all other messages directly to OpenAI
          console.log('📤 Forwarding JSON message to OpenAI:', message.type);
          if (openaiWs.readyState === WebSocket.OPEN) {
            openaiWs.send(data);
          }
        }
      } catch (error) {
        // If it's not JSON, it might be binary audio data - forward it
        console.log('📤 Forwarding BINARY audio data to OpenAI, size:', data.length);
        if (openaiWs.readyState === WebSocket.OPEN) {
          openaiWs.send(data);
        }
      }
    });

    // Handle client WebSocket close
    ws.on('close', (code, reason) => {
      console.log(`Voice WebSocket closed for user: ${userId}, code: ${code}, reason: ${reason}`);
      if (openaiWs && openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.close();
      }
    });

    // Handle client WebSocket errors
    ws.on('error', (error) => {
      console.error('Client WebSocket error:', error);
      if (openaiWs && openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.close();
      }
    });
  });
  
  console.log('Voice proxy WebSocket server initialized');
}