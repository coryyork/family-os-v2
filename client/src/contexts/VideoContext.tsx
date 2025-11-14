import { createContext, useContext, useState, type ReactNode } from 'react';

interface VideoContextType {
  isCallActive: boolean;
  activeTeamId: string | null;
  startCall: (teamId: string) => void;
  endCall: () => void;
}

const VideoContext = createContext<VideoContextType | undefined>(undefined);

export function VideoProvider({ children }: { children: ReactNode }) {
  const [isCallActive, setIsCallActive] = useState(false);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);

  const startCall = (teamId: string) => {
    setActiveTeamId(teamId);
    setIsCallActive(true);
  };

  const endCall = () => {
    setIsCallActive(false);
    setActiveTeamId(null);
  };

  return (
    <VideoContext.Provider value={{ isCallActive, activeTeamId, startCall, endCall }}>
      {children}
    </VideoContext.Provider>
  );
}

export function useVideo() {
  const context = useContext(VideoContext);
  if (context === undefined) {
    throw new Error('useVideo must be used within a VideoProvider');
  }
  return context;
}
