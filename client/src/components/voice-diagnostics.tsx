import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/use-auth';

interface DiagnosticResult {
  step: string;
  status: 'pending' | 'success' | 'error';
  message: string;
  details?: any;
}

export function VoiceDiagnostics() {
  const [results, setResults] = useState<DiagnosticResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const { user } = useAuth();

  const addResult = (step: string, status: 'success' | 'error', message: string, details?: any) => {
    setResults(prev => [...prev, { step, status, message, details }]);
  };

  const runDiagnostics = async () => {
    setIsRunning(true);
    setResults([]);

    try {
      // Step 1: Check browser compatibility
      addResult('Browser Support', 'pending', 'Checking browser compatibility...');
      
      const hasWebRTC = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      const hasWebSocket = typeof WebSocket !== 'undefined';
      const hasAudioContext = !!(window.AudioContext || (window as any).webkitAudioContext);
      const hasSpeechRecognition = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
      
      if (hasWebRTC && hasWebSocket && hasAudioContext) {
        addResult('Browser Support', 'success', 'Browser supports all required APIs', {
          webRTC: hasWebRTC,
          webSocket: hasWebSocket,
          audioContext: hasAudioContext,
          speechRecognition: hasSpeechRecognition
        });
      } else {
        addResult('Browser Support', 'error', 'Browser missing required APIs', {
          webRTC: hasWebRTC,
          webSocket: hasWebSocket,
          audioContext: hasAudioContext,
          speechRecognition: hasSpeechRecognition
        });
        return;
      }

      // Step 2: Check environment context
      addResult('Environment', 'pending', 'Checking environment context...');
      
      const isSecureContext = window.isSecureContext;
      const isLocalhost = window.location.hostname === 'localhost';
      const isProduction = window.location.hostname.includes('.replit.app') || window.location.hostname.includes('.repl.co');
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isStandalone = (navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;
      
      addResult('Environment', 'success', 'Environment details captured', {
        isSecureContext,
        isLocalhost,
        isProduction,
        isIOS,
        isStandalone,
        userAgent: navigator.userAgent.substring(0, 100) + '...',
        protocol: window.location.protocol,
        hostname: window.location.hostname
      });

      // Step 3: Check authentication
      addResult('Authentication', 'pending', 'Checking user authentication...');
      
      if (user?.id && user?.companyId) {
        addResult('Authentication', 'success', 'User is authenticated', {
          hasUserId: !!user.id,
          hasCompanyId: !!user.companyId,
          username: user.username
        });
      } else {
        addResult('Authentication', 'error', 'User authentication missing', {
          hasUserId: !!user?.id,
          hasCompanyId: !!user?.companyId
        });
        return;
      }

      // Step 4: Check microphone permissions
      addResult('Microphone', 'pending', 'Checking microphone access...');
      
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
        addResult('Microphone', 'success', 'Microphone access granted');
      } catch (error: any) {
        addResult('Microphone', 'error', `Microphone access failed: ${error.message}`, {
          errorName: error.name,
          errorMessage: error.message
        });
        return;
      }

      // Step 5: Check OpenAI API availability
      addResult('OpenAI API', 'pending', 'Checking OpenAI API connection...');
      
      try {
        const response = await fetch('/api/ai/realtime-session', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });
        
        if (response.ok) {
          const data = await response.json();
          addResult('OpenAI API', 'success', 'OpenAI session token generated', {
            hasToken: !!data.session_token,
            expiresAt: data.expires_at
          });
        } else {
          const errorText = await response.text();
          addResult('OpenAI API', 'error', `OpenAI API failed: ${response.status}`, {
            status: response.status,
            error: errorText
          });
          return;
        }
      } catch (error: any) {
        addResult('OpenAI API', 'error', `OpenAI API request failed: ${error.message}`, error);
        return;
      }

      // Step 6: Check WebSocket config endpoint
      addResult('WebSocket Config', 'pending', 'Checking WebSocket configuration...');
      
      try {
        const response = await fetch('/api/ws-config', { credentials: 'include' });
        if (response.ok) {
          const config = await response.json();
          addResult('WebSocket Config', 'success', 'WebSocket config retrieved', config);
        } else {
          addResult('WebSocket Config', 'error', `WebSocket config failed: ${response.status}`);
        }
      } catch (error: any) {
        addResult('WebSocket Config', 'error', `WebSocket config request failed: ${error.message}`, error);
      }

      // Step 7: Test WebSocket connection
      addResult('WebSocket Connection', 'pending', 'Testing WebSocket connection...');
      
      try {
        const wsConfig = await fetch('/api/ws-config', { credentials: 'include' }).then(r => r.json());
        const wsUrl = `${wsConfig.voiceUrl}?userId=${user.id}&companyId=${user.companyId}`;
        
        const ws = new WebSocket(wsUrl);
        
        const connectionPromise = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            ws.close();
            reject(new Error('WebSocket connection timeout'));
          }, 10000);
          
          ws.onopen = () => {
            clearTimeout(timeout);
            ws.close();
            resolve('Connected');
          };
          
          ws.onerror = (error) => {
            clearTimeout(timeout);
            reject(error);
          };
        });
        
        await connectionPromise;
        addResult('WebSocket Connection', 'success', 'WebSocket connection successful');
        
      } catch (error: any) {
        addResult('WebSocket Connection', 'error', `WebSocket connection failed: ${error.message}`, error);
      }

    } catch (error: any) {
      addResult('Diagnostics', 'error', `Diagnostics failed: ${error.message}`, error);
    } finally {
      setIsRunning(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success': return 'bg-green-100 text-green-800';
      case 'error': return 'bg-red-100 text-red-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle>Voice Connection Diagnostics</CardTitle>
        <Button 
          onClick={runDiagnostics} 
          disabled={isRunning}
          data-testid="button-run-diagnostics"
        >
          {isRunning ? 'Running Diagnostics...' : 'Run Voice Diagnostics'}
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {results.map((result, index) => (
            <div key={index} className="flex items-start gap-3 p-3 border rounded-lg">
              <Badge className={getStatusColor(result.status)}>
                {result.status}
              </Badge>
              <div className="flex-1">
                <div className="font-medium">{result.step}</div>
                <div className="text-sm text-gray-600">{result.message}</div>
                {result.details && (
                  <details className="mt-2">
                    <summary className="text-xs text-blue-600 cursor-pointer">Show Details</summary>
                    <pre className="mt-1 text-xs bg-gray-50 p-2 rounded overflow-auto">
                      {JSON.stringify(result.details, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}