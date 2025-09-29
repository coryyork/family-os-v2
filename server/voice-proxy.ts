import { WebSocket, WebSocketServer } from 'ws';
import { IncomingMessage } from 'http';
import { Server } from 'http';
import { storage } from './storage';
import { getRealtimeToolDefinitions } from './ai-tools';
import session from 'express-session';
import { parse } from 'cookie';
import signature from 'cookie-signature';

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  openaiWs?: WebSocket;
}

export function setupVoiceProxy(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  // Handle upgrade requests for voice assistant WebSocket
  server.on('upgrade', async (request: IncomingMessage, socket: any, head: Buffer) => {
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    
    if (url.pathname === '/api/voice/realtime') {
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
        wss.handleUpgrade(request, socket, head, (ws) => {
          const authenticatedWs = ws as AuthenticatedWebSocket;
          authenticatedWs.userId = userId;
          wss.emit('connection', authenticatedWs, request);
        });
      } catch (error) {
        console.error('Voice proxy upgrade error:', error);
        socket.write('HTTP/1.1 500 Internal Server Error\r\n\r\n');
        socket.destroy();
      }
    }
  });

  // Handle WebSocket connections
  wss.on('connection', async (ws: AuthenticatedWebSocket) => {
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

    // Connect to OpenAI Realtime API
    const openaiUrl = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17';
    const openaiWs = new WebSocket(openaiUrl, {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1'
      }
    });

    ws.openaiWs = openaiWs;

    // Handle OpenAI connection open
    openaiWs.on('open', () => {
      console.log('Connected to OpenAI Realtime API');
      
      // Send initial session configuration
      const sessionConfig = {
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          instructions: aiSettings?.voiceInstructions || 
            "You are a helpful AI assistant for a project management application. " +
            "You can help users manage their todos, goals, issues, and knowledge base. " +
            "Be concise and friendly. " + 
            (aiSettings?.voicePersonality ? `Personality traits: ${aiSettings.voicePersonality.join(', ')}.` : ''),
          voice: aiSettings?.voiceSelection || 'alloy',
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: {
            model: 'whisper-1'
          },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500
          },
          tools: getRealtimeToolDefinitions(),
          tool_choice: 'auto',
          temperature: 0.8
        }
      };
      
      openaiWs.send(JSON.stringify(sessionConfig));
      
      // Notify client that connection is ready
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'session.created',
          session: {
            id: 'voice-session-' + Date.now(),
            voice: sessionConfig.session.voice
          }
        }));
      }
    });

    // Forward messages from client to OpenAI
    ws.on('message', (data: WebSocket.RawData) => {
      try {
        const message = JSON.parse(data.toString());
        
        // Handle tool execution context
        if (message.type === 'response.create' && message.response?.tools) {
          // Add user context to tool calls
          message.response.tools = message.response.tools.map((tool: any) => ({
            ...tool,
            context: { userId }
          }));
        }
        
        // Forward to OpenAI
        if (openaiWs.readyState === WebSocket.OPEN) {
          openaiWs.send(JSON.stringify(message));
        }
      } catch (error) {
        console.error('Failed to process client message:', error);
        ws.send(JSON.stringify({
          type: 'error',
          error: {
            message: 'Failed to process message'
          }
        }));
      }
    });

    // Forward messages from OpenAI to client
    openaiWs.on('message', async (data: WebSocket.RawData) => {
      try {
        const message = JSON.parse(data.toString());
        
        // Handle tool calls from OpenAI Realtime API
        if (message.type === 'response.function_call_arguments.done') {
          const { name, arguments: args, call_id } = message;
          
          try {
            // Get user info for context
            const user = await storage.getUser(userId);
            if (!user) {
              throw new Error('User not found');
            }
            
            // Execute the tool
            const { aiToolFunctions, executeTool } = await import('./ai-tools');
            const params = JSON.parse(args);
            const result = await executeTool(name, params, { 
              userId,
              companyId: user.companyId 
            });
            
            // Send tool result back to OpenAI
            const toolResponse = {
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: call_id,
                output: JSON.stringify(result)
              }
            };
            
            openaiWs.send(JSON.stringify(toolResponse));
            
            // Also trigger a response to continue conversation
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
          } catch (toolError) {
            console.error('Tool execution error:', toolError);
            
            // Send error response to OpenAI
            const errorResponse = {
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: call_id,
                output: JSON.stringify({
                  error: 'Tool execution failed',
                  message: toolError instanceof Error ? toolError.message : 'Unknown error'
                })
              }
            };
            
            openaiWs.send(JSON.stringify(errorResponse));
            
            // Also trigger a response to continue conversation
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
          }
        }
        
        // Forward all messages to client
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(message));
        }
      } catch (error) {
        console.error('Failed to process OpenAI message:', error);
      }
    });

    // Handle OpenAI WebSocket errors
    openaiWs.on('error', (error) => {
      console.error('OpenAI WebSocket error:', error);
      ws.send(JSON.stringify({
        type: 'error',
        error: {
          message: 'Connection to voice service failed'
        }
      }));
    });

    // Handle OpenAI WebSocket close
    openaiWs.on('close', (code, reason) => {
      console.log('OpenAI WebSocket closed:', code, reason?.toString());
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'Voice service disconnected');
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

  return wss;
}