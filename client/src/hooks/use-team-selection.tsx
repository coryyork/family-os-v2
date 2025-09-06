import { useState, useEffect } from "react";

// Custom event name for team changes
const TEAM_CHANGE_EVENT = 'teamSelectionChanged';

// Custom event dispatcher for same-tab communication
export function dispatchTeamChange(teamId: string) {
  // Save to localStorage
  try {
    localStorage.setItem('selectedTeamId', teamId);
  } catch (e) {
    console.error("Failed to save team selection:", e);
  }
  
  // Dispatch custom event for same-tab synchronization
  window.dispatchEvent(new CustomEvent(TEAM_CHANGE_EVENT, { 
    detail: { teamId } 
  }));
}

export function useTeamSelection() {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    // Initialize from localStorage if available
    const storedTeamId = localStorage.getItem('selectedTeamId') || "";
    return storedTeamId;
  });
  
  useEffect(() => {
    // Handler for same-tab team changes
    const handleTeamChange = (event: CustomEvent<{ teamId: string }>) => {
      const newTeamId = event.detail.teamId;
      setSelectedTeamId(newTeamId);
    };
    
    // Handler for cross-tab team changes (localStorage events)
    const handleStorageChange = () => {
      const newTeamId = localStorage.getItem('selectedTeamId') || "";
      setSelectedTeamId(newTeamId);
    };
    
    // Listen for both same-tab custom events and cross-tab storage events
    window.addEventListener(TEAM_CHANGE_EVENT, handleTeamChange as EventListener);
    window.addEventListener('storage', handleStorageChange);
    
    return () => {
      window.removeEventListener(TEAM_CHANGE_EVENT, handleTeamChange as EventListener);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);
  
  return {
    selectedTeamId,
    setSelectedTeamId: dispatchTeamChange
  };
}