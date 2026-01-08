import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { 
  Video, 
  VideoOff,
  Camera, 
  Circle, 
  Square, 
  StopCircle, 
  Pause, 
  Play,
  Trash2,
  Download,
  Check,
  X,
  Pencil,
  Eraser,
  Type,
  Undo,
  Redo,
  MousePointer,
  Highlighter,
  Loader2,
  Monitor,
  Mic,
  MicOff
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ScreenCaptureProps {
  onCapture: (file: File, type: 'video' | 'image') => void;
  onCancel: () => void;
}

type Tool = 'select' | 'pen' | 'highlighter' | 'arrow' | 'rectangle' | 'circle' | 'text' | 'eraser';
type RecordingState = 'idle' | 'recording' | 'paused' | 'stopped';

interface DrawAction {
  tool: Tool;
  color: string;
  strokeWidth: number;
  points: { x: number; y: number }[];
  text?: string;
}

const COLORS = [
  '#ef4444', // red
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#3b82f6', // blue
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#000000', // black
  '#ffffff', // white
];

export default function ScreenCapture({ onCapture, onCancel }: ScreenCaptureProps) {
  const [activeTab, setActiveTab] = useState<'record' | 'screenshot'>('screenshot');
  
  // Recording state
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  
  // Screenshot state
  const [screenshotImage, setScreenshotImage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Annotation state
  const [selectedTool, setSelectedTool] = useState<Tool>('pen');
  const [selectedColor, setSelectedColor] = useState('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [currentAction, setCurrentAction] = useState<DrawAction | null>(null);
  const [undoneActions, setUndoneActions] = useState<DrawAction[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  
  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const liveWebcamRef = useRef<HTMLVideoElement>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [recordedUrl]);

  // Apply webcam stream to live preview when recording starts
  useEffect(() => {
    if (recordingState === 'recording' && videoEnabled && webcamStreamRef.current && liveWebcamRef.current) {
      liveWebcamRef.current.srcObject = webcamStreamRef.current;
      liveWebcamRef.current.play().catch(() => {});
    }
    
    // Clear when recording stops
    if (recordingState === 'stopped' || recordingState === 'idle') {
      if (liveWebcamRef.current) {
        liveWebcamRef.current.srcObject = null;
      }
    }
  }, [recordingState, videoEnabled]);

  // Start screen recording with optional PiP webcam overlay
  const startRecording = async () => {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { 
          displaySurface: 'monitor',
          frameRate: 30
        },
        audio: audioEnabled
      });

      displayStreamRef.current = displayStream;
      
      let webcamStream: MediaStream | null = null;
      
      // Get webcam if video is enabled
      if (videoEnabled) {
        try {
          webcamStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 320, facingMode: 'user' },
            audio: false
          });
          webcamStreamRef.current = webcamStream;
          setIsWebcamActive(true);
          
          // Set up webcam video element for compositing
          if (liveWebcamRef.current) {
            liveWebcamRef.current.srcObject = webcamStream;
            liveWebcamRef.current.play();
          }
        } catch (webcamError) {
          console.log('Webcam not available, recording without PiP');
          setIsWebcamActive(false);
        }
      }

      let finalStream: MediaStream;
      
      // If webcam is enabled and available, composite screen + webcam
      if (videoEnabled && webcamStream) {
        // Create canvas for compositing
        const pipCanvas = document.createElement('canvas');
        pipCanvasRef.current = pipCanvas;
        
        // Create video elements for screen and webcam
        const displayVideo = document.createElement('video');
        displayVideo.srcObject = displayStream;
        displayVideo.muted = true;
        await displayVideo.play();
        pipVideoRef.current = displayVideo;
        
        const webcamVideo = document.createElement('video');
        webcamVideo.srcObject = webcamStream;
        webcamVideo.muted = true;
        await webcamVideo.play();
        webcamVideoRef.current = webcamVideo;
        
        // Set canvas size to match display stream
        const videoTrack = displayStream.getVideoTracks()[0];
        const settings = videoTrack.getSettings();
        pipCanvas.width = settings.width || 1920;
        pipCanvas.height = settings.height || 1080;
        
        const ctx = pipCanvas.getContext('2d');
        
        // PiP circle size and position (bottom-right corner)
        const pipSize = Math.min(pipCanvas.width, pipCanvas.height) * 0.15;
        const pipMargin = 30;
        const pipX = pipCanvas.width - pipSize - pipMargin;
        const pipY = pipCanvas.height - pipSize - pipMargin;
        
        // Compositing loop
        const drawFrame = () => {
          if (!ctx || !pipVideoRef.current || !webcamVideoRef.current) return;
          
          // Draw screen
          ctx.drawImage(pipVideoRef.current, 0, 0, pipCanvas.width, pipCanvas.height);
          
          // Draw circular webcam overlay
          ctx.save();
          ctx.beginPath();
          ctx.arc(pipX + pipSize / 2, pipY + pipSize / 2, pipSize / 2, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          
          // Draw webcam centered in the circle
          const webcamAspect = webcamVideoRef.current.videoWidth / webcamVideoRef.current.videoHeight;
          let srcWidth = webcamVideoRef.current.videoWidth;
          let srcHeight = webcamVideoRef.current.videoHeight;
          let srcX = 0;
          let srcY = 0;
          
          // Crop to square
          if (webcamAspect > 1) {
            srcWidth = srcHeight;
            srcX = (webcamVideoRef.current.videoWidth - srcWidth) / 2;
          } else {
            srcHeight = srcWidth;
            srcY = (webcamVideoRef.current.videoHeight - srcHeight) / 2;
          }
          
          ctx.drawImage(
            webcamVideoRef.current,
            srcX, srcY, srcWidth, srcHeight,
            pipX, pipY, pipSize, pipSize
          );
          ctx.restore();
          
          // Draw border around PiP circle
          ctx.beginPath();
          ctx.arc(pipX + pipSize / 2, pipY + pipSize / 2, pipSize / 2, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.stroke();
          
          animationFrameRef.current = requestAnimationFrame(drawFrame);
        };
        
        drawFrame();
        
        // Get stream from canvas
        const canvasStream = pipCanvas.captureStream(30);
        
        // Add audio tracks
        const audioTracks: MediaStreamTrack[] = [];
        
        // Add system audio if available
        displayStream.getAudioTracks().forEach(track => audioTracks.push(track));
        
        // Add microphone audio if enabled
        if (audioEnabled) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            micStream.getAudioTracks().forEach(track => audioTracks.push(track));
          } catch (micError) {
            console.log('Microphone not available');
          }
        }
        
        finalStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioTracks
        ]);
      } else {
        // No PiP - just use display stream with optional mic
        let combinedStream = displayStream;
        
        if (audioEnabled) {
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const audioTrack = audioStream.getAudioTracks()[0];
            if (audioTrack) {
              combinedStream = new MediaStream([
                ...displayStream.getVideoTracks(),
                ...displayStream.getAudioTracks(),
                audioTrack
              ]);
            }
          } catch (audioError) {
            console.log('Microphone not available, recording without audio');
          }
        }
        
        finalStream = combinedStream;
      }

      streamRef.current = finalStream;
      chunksRef.current = [];

      const mediaRecorder = new MediaRecorder(finalStream, {
        mimeType: 'video/webm;codecs=vp9'
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordingState('stopped');
        setIsWebcamActive(false);
        
        // Cleanup all streams
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
        }
        if (webcamStreamRef.current) {
          webcamStreamRef.current.getTracks().forEach(track => track.stop());
          webcamStreamRef.current = null;
        }
        if (displayStreamRef.current) {
          displayStreamRef.current.getTracks().forEach(track => track.stop());
          displayStreamRef.current = null;
        }
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
          animationFrameRef.current = null;
        }
      };

      // Handle when user stops sharing
      displayStream.getVideoTracks()[0].onended = () => {
        stopRecording();
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(1000); // Capture in 1-second chunks
      
      setRecordingState('recording');
      setRecordingTime(0);
      
      // Start timer
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (error: any) {
      console.error('Failed to start recording:', error);
      // Provide user-friendly error message for common issues
      const errorMessage = error?.name === 'NotAllowedError' 
        ? 'Screen sharing permission was denied. Please allow screen sharing to record.'
        : error?.name === 'NotSupportedError'
        ? 'Screen sharing is not supported on this device or browser. Try using a camera recording instead.'
        : 'Unable to start screen recording. Please try again or use camera recording.';
      
      setError(errorMessage);
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && recordingState === 'recording') {
      mediaRecorderRef.current.pause();
      setRecordingState('paused');
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && recordingState === 'paused') {
      mediaRecorderRef.current.resume();
      setRecordingState('recording');
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const discardRecording = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordingState('idle');
    setRecordingTime(0);
  };

  const saveRecording = () => {
    if (recordedBlob) {
      const file = new File([recordedBlob], `screen-recording-${Date.now()}.webm`, { type: 'video/webm' });
      onCapture(file, 'video');
    }
  };

  // Screenshot capture
  const captureScreenshot = async () => {
    try {
      setIsCapturing(true);
      
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor' }
      });
      
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();

      // Wait a frame to ensure video is ready
      await new Promise(resolve => requestAnimationFrame(resolve));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        setScreenshotImage(dataUrl);
        setActions([]);
        setUndoneActions([]);
      }

      // Stop the stream
      stream.getTracks().forEach(track => track.stop());
      setIsCapturing(false);
    } catch (error) {
      console.error('Failed to capture screenshot:', error);
      setIsCapturing(false);
    }
  };

  const discardScreenshot = () => {
    setScreenshotImage(null);
    setActions([]);
    setUndoneActions([]);
  };

  const saveScreenshot = () => {
    const canvas = canvasRef.current;
    if (!canvas || !screenshotImage) return;

    // Create a new canvas with the screenshot and annotations
    const finalCanvas = document.createElement('canvas');
    const ctx = finalCanvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      finalCanvas.width = img.width;
      finalCanvas.height = img.height;
      
      // Draw the original image
      ctx.drawImage(img, 0, 0);
      
      // Calculate scale factor between display canvas and original image
      const scaleX = img.width / canvas.width;
      const scaleY = img.height / canvas.height;
      
      // Draw all annotations with proper scaling
      actions.forEach(action => {
        drawActionOnContext(ctx, action, scaleX, scaleY);
      });

      finalCanvas.toBlob((blob) => {
        if (blob) {
          const file = new File([blob], `screenshot-${Date.now()}.png`, { type: 'image/png' });
          onCapture(file, 'image');
        }
      }, 'image/png');
    };
    img.src = screenshotImage;
  };

  const drawActionOnContext = (
    ctx: CanvasRenderingContext2D, 
    action: DrawAction, 
    scaleX: number = 1, 
    scaleY: number = 1
  ) => {
    // Save context state to properly restore after each action
    ctx.save();
    
    ctx.strokeStyle = action.color;
    ctx.fillStyle = action.color;
    ctx.lineWidth = action.strokeWidth * Math.max(scaleX, scaleY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 1;

    if (action.tool === 'highlighter') {
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = action.strokeWidth * 3 * Math.max(scaleX, scaleY);
    }

    const points = action.points.map(p => ({ 
      x: p.x * scaleX, 
      y: p.y * scaleY 
    }));

    switch (action.tool) {
      case 'pen':
      case 'highlighter':
        if (points.length < 2) {
          ctx.restore();
          return;
        }
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
        break;

      case 'arrow':
        if (points.length < 2) {
          ctx.restore();
          return;
        }
        const start = points[0];
        const end = points[points.length - 1];
        
        // Draw line
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        
        // Draw arrowhead
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const arrowLength = 15 * Math.max(scaleX, scaleY);
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - arrowLength * Math.cos(angle - Math.PI / 6),
          end.y - arrowLength * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - arrowLength * Math.cos(angle + Math.PI / 6),
          end.y - arrowLength * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
        break;

      case 'rectangle':
        if (points.length < 2) {
          ctx.restore();
          return;
        }
        const rectStart = points[0];
        const rectEnd = points[points.length - 1];
        ctx.strokeRect(
          rectStart.x,
          rectStart.y,
          rectEnd.x - rectStart.x,
          rectEnd.y - rectStart.y
        );
        break;

      case 'circle':
        if (points.length < 2) {
          ctx.restore();
          return;
        }
        const circleStart = points[0];
        const circleEnd = points[points.length - 1];
        const radiusX = Math.abs(circleEnd.x - circleStart.x) / 2;
        const radiusY = Math.abs(circleEnd.y - circleStart.y) / 2;
        const centerX = circleStart.x + (circleEnd.x - circleStart.x) / 2;
        const centerY = circleStart.y + (circleEnd.y - circleStart.y) / 2;
        
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
        ctx.stroke();
        break;

      case 'text':
        if (action.text && points.length > 0) {
          ctx.font = `${16 * Math.max(scaleX, scaleY)}px sans-serif`;
          ctx.fillText(action.text, points[0].x, points[0].y);
        }
        break;

      case 'eraser':
        // Eraser draws white strokes to "erase" underlying content
        if (points.length < 2) {
          ctx.restore();
          return;
        }
        ctx.strokeStyle = '#ffffff';
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = action.strokeWidth * 3 * Math.max(scaleX, scaleY);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
        break;
    }
    
    // Restore context state to ensure clean slate for next action
    ctx.restore();
  };

  // Canvas drawing handlers
  const getCanvasPoint = (e: React.MouseEvent | React.TouchEvent): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (selectedTool === 'select') return;
    const point = getCanvasPoint(e);
    if (!point) return;

    setIsDrawing(true);
    setCurrentAction({
      tool: selectedTool,
      color: selectedColor,
      strokeWidth,
      points: [point]
    });
    setUndoneActions([]);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !currentAction) return;
    const point = getCanvasPoint(e);
    if (!point) return;

    setCurrentAction(prev => prev ? {
      ...prev,
      points: [...prev.points, point]
    } : null);
  };

  const handleMouseUp = () => {
    if (isDrawing && currentAction && currentAction.points.length > 0) {
      setActions(prev => [...prev, currentAction]);
    }
    setIsDrawing(false);
    setCurrentAction(null);
  };

  const handleUndo = () => {
    if (actions.length === 0) return;
    const lastAction = actions[actions.length - 1];
    setActions(prev => prev.slice(0, -1));
    setUndoneActions(prev => [...prev, lastAction]);
  };

  const handleRedo = () => {
    if (undoneActions.length === 0) return;
    const lastUndone = undoneActions[undoneActions.length - 1];
    setUndoneActions(prev => prev.slice(0, -1));
    setActions(prev => [...prev, lastUndone]);
  };

  // Redraw canvas when actions change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !screenshotImage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      // Set canvas size to match container
      const container = containerRef.current;
      if (container) {
        const maxWidth = container.clientWidth;
        const maxHeight = 400;
        const scale = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
      }

      // Draw image
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Draw all actions
      actions.forEach(action => drawActionOnContext(ctx, action));

      // Draw current action
      if (currentAction) {
        drawActionOnContext(ctx, currentAction);
      }
    };
    img.src = screenshotImage;
  }, [screenshotImage, actions, currentAction]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const toolButtons: { tool: Tool; icon: any; label: string }[] = [
    { tool: 'select', icon: MousePointer, label: 'Select' },
    { tool: 'pen', icon: Pencil, label: 'Pen' },
    { tool: 'highlighter', icon: Highlighter, label: 'Highlighter' },
    { tool: 'arrow', icon: MousePointer, label: 'Arrow' },
    { tool: 'rectangle', icon: Square, label: 'Rectangle' },
    { tool: 'circle', icon: Circle, label: 'Circle' },
  ];

  return (
    <Card className="w-full">
      <CardContent className="p-4">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'record' | 'screenshot')}>
          <TabsList className="grid w-full grid-cols-2 mb-4">
            <TabsTrigger value="screenshot" className="gap-2" data-testid="tab-screenshot">
              <Camera className="h-4 w-4" />
              Screenshot
            </TabsTrigger>
            <TabsTrigger value="record" className="gap-2" data-testid="tab-record">
              <Video className="h-4 w-4" />
              Record
            </TabsTrigger>
          </TabsList>

          <TabsContent value="record" className="space-y-4">
            {recordingState === 'idle' && (
              <div className="text-center space-y-4 py-8">
                <Monitor className="h-16 w-16 mx-auto text-muted-foreground" />
                <div>
                  <h3 className="font-medium">Record Your Screen</h3>
                  <p className="text-sm text-muted-foreground">
                    Share your screen to show us exactly what you see
                  </p>
                </div>
                
                {error && (
                  <div className="bg-destructive/10 text-destructive border border-destructive/20 rounded-md p-3 text-sm">
                    {error}
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="ml-2" 
                      onClick={() => setError(null)}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
                
                <div className="flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAudioEnabled(!audioEnabled)}
                    className={cn("gap-2", audioEnabled && "bg-green-100 border-green-500 text-green-700 dark:bg-green-900/30 dark:text-green-400")}
                    data-testid="button-toggle-audio"
                  >
                    {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                    {audioEnabled ? 'Audio On' : 'Audio Off'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVideoEnabled(!videoEnabled)}
                    className={cn("gap-2", videoEnabled && "bg-blue-100 border-blue-500 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400")}
                    data-testid="button-toggle-video"
                  >
                    {videoEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                    {videoEnabled ? 'Video On' : 'Video Off'}
                  </Button>
                </div>
                
                {videoEnabled && (
                  <div className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                    <Video className="h-3 w-3" />
                    Your face will appear in a circle at the bottom-right corner
                  </div>
                )}

                <Button onClick={startRecording} className="gap-2" data-testid="button-start-recording">
                  <Circle className="h-4 w-4 fill-current" />
                  Start Recording
                </Button>
              </div>
            )}

            {(recordingState === 'recording' || recordingState === 'paused') && (
              <div className="text-center space-y-4 py-8">
                <div className="relative inline-block">
                  <div className={cn(
                    "h-16 w-16 mx-auto rounded-full flex items-center justify-center",
                    recordingState === 'recording' 
                      ? "bg-red-500 animate-pulse" 
                      : "bg-yellow-500"
                  )}>
                    {recordingState === 'recording' ? (
                      <Circle className="h-8 w-8 text-white fill-current" />
                    ) : (
                      <Pause className="h-8 w-8 text-white" />
                    )}
                  </div>
                  
                  {/* Live webcam preview during recording */}
                  {videoEnabled && isWebcamActive && (
                    <div className="absolute -bottom-2 -right-2 w-12 h-12 rounded-full overflow-hidden border-2 border-white shadow-lg">
                      <video
                        ref={liveWebcamRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover scale-x-[-1]"
                        data-testid="live-webcam-preview"
                      />
                    </div>
                  )}
                </div>
                
                <div className="text-2xl font-mono font-bold" data-testid="recording-time">
                  {formatTime(recordingTime)}
                </div>
                <p className="text-sm text-muted-foreground">
                  {recordingState === 'recording' ? 'Recording...' : 'Paused'}
                  {videoEnabled && isWebcamActive && (
                    <span className="ml-2 text-blue-500">• PiP Active</span>
                  )}
                </p>

                <div className="flex items-center justify-center gap-2">
                  {recordingState === 'recording' ? (
                    <Button variant="outline" onClick={pauseRecording} className="gap-2" data-testid="button-pause-recording">
                      <Pause className="h-4 w-4" />
                      Pause
                    </Button>
                  ) : (
                    <Button variant="outline" onClick={resumeRecording} className="gap-2" data-testid="button-resume-recording">
                      <Play className="h-4 w-4" />
                      Resume
                    </Button>
                  )}
                  <Button variant="destructive" onClick={stopRecording} className="gap-2" data-testid="button-stop-recording">
                    <StopCircle className="h-4 w-4" />
                    Stop
                  </Button>
                </div>
              </div>
            )}

            {recordingState === 'stopped' && recordedUrl && (
              <div className="space-y-4">
                <video
                  ref={videoPreviewRef}
                  src={recordedUrl}
                  controls
                  className="w-full rounded-lg max-h-[300px]"
                  data-testid="video-preview"
                />
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={discardRecording} className="gap-2" data-testid="button-discard-recording">
                    <Trash2 className="h-4 w-4" />
                    Discard
                  </Button>
                  <Button onClick={saveRecording} className="gap-2" data-testid="button-use-recording">
                    <Check className="h-4 w-4" />
                    Use This Recording
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="screenshot" className="space-y-4">
            {!screenshotImage ? (
              <div className="text-center space-y-4 py-8">
                <Camera className="h-16 w-16 mx-auto text-muted-foreground" />
                <div>
                  <h3 className="font-medium">Capture Screenshot</h3>
                  <p className="text-sm text-muted-foreground">
                    Take a screenshot and annotate it to show the issue
                  </p>
                </div>
                <Button 
                  onClick={captureScreenshot} 
                  disabled={isCapturing}
                  className="gap-2" 
                  data-testid="button-capture-screenshot"
                >
                  {isCapturing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  {isCapturing ? 'Select Screen...' : 'Capture Screenshot'}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Annotation Toolbar */}
                <div className="flex flex-wrap items-center gap-2 p-2 bg-muted rounded-lg">
                  {/* Tools */}
                  <div className="flex items-center gap-1">
                    {toolButtons.map(({ tool, icon: Icon, label }) => (
                      <Button
                        key={tool}
                        variant={selectedTool === tool ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setSelectedTool(tool)}
                        title={label}
                        className="h-8 w-8 p-0"
                        data-testid={`tool-${tool}`}
                      >
                        <Icon className="h-4 w-4" />
                      </Button>
                    ))}
                  </div>

                  <div className="w-px h-6 bg-border" />

                  {/* Colors */}
                  <div className="flex items-center gap-1">
                    {COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => setSelectedColor(color)}
                        className={cn(
                          "h-6 w-6 rounded-full border-2 transition-transform",
                          selectedColor === color ? "scale-125 border-foreground" : "border-transparent hover:scale-110"
                        )}
                        style={{ backgroundColor: color }}
                        data-testid={`color-${color}`}
                      />
                    ))}
                  </div>

                  <div className="w-px h-6 bg-border" />

                  {/* Stroke Width */}
                  <div className="flex items-center gap-2 min-w-[100px]">
                    <span className="text-xs text-muted-foreground">Size:</span>
                    <Slider
                      value={[strokeWidth]}
                      onValueChange={([v]) => setStrokeWidth(v)}
                      min={1}
                      max={10}
                      step={1}
                      className="w-16"
                      data-testid="slider-stroke-width"
                    />
                  </div>

                  <div className="w-px h-6 bg-border" />

                  {/* Undo/Redo */}
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleUndo}
                      disabled={actions.length === 0}
                      className="h-8 w-8 p-0"
                      data-testid="button-undo"
                    >
                      <Undo className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleRedo}
                      disabled={undoneActions.length === 0}
                      className="h-8 w-8 p-0"
                      data-testid="button-redo"
                    >
                      <Redo className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Canvas */}
                <div 
                  ref={containerRef}
                  className="relative overflow-hidden rounded-lg border bg-muted"
                >
                  <canvas
                    ref={canvasRef}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    className={cn(
                      "max-w-full cursor-crosshair",
                      selectedTool === 'select' && "cursor-default"
                    )}
                    data-testid="annotation-canvas"
                  />
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={discardScreenshot} className="gap-2" data-testid="button-discard-screenshot">
                    <Trash2 className="h-4 w-4" />
                    Discard
                  </Button>
                  <Button onClick={saveScreenshot} className="gap-2" data-testid="button-use-screenshot">
                    <Check className="h-4 w-4" />
                    Use This Screenshot
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Cancel button at bottom */}
        <div className="mt-4 pt-4 border-t">
          <Button variant="ghost" onClick={onCancel} className="w-full" data-testid="button-cancel-capture">
            <X className="h-4 w-4 mr-2" />
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
