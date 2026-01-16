import { createContext, useContext, useState, ReactNode } from "react";

interface DashboardContextType {
  isEditMode: boolean;
  setIsEditMode: (value: boolean) => void;
}

const DashboardContext = createContext<DashboardContextType | undefined>(undefined);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [isEditMode, setIsEditMode] = useState(false);

  return (
    <DashboardContext.Provider value={{ isEditMode, setIsEditMode }}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used within a DashboardProvider");
  }
  return context;
}

export function useDashboardOptional() {
  return useContext(DashboardContext);
}
