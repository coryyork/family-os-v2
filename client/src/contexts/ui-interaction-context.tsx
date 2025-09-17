import { createContext, useContext, useState, ReactNode } from "react";

interface UIInteractionContextType {
  isEditingForm: boolean;
  setIsEditingForm: (editing: boolean) => void;
  setEditingWithTimeout: (editing: boolean, timeoutMs?: number) => void;
}

const UIInteractionContext = createContext<UIInteractionContextType | undefined>(undefined);

interface UIInteractionProviderProps {
  children: ReactNode;
}

export function UIInteractionProvider({ children }: UIInteractionProviderProps) {
  const [isEditingForm, setIsEditingFormState] = useState(false);
  const [timeoutId, setTimeoutId] = useState<NodeJS.Timeout | null>(null);

  const setIsEditingForm = (editing: boolean) => {
    // Clear any existing timeout
    if (timeoutId) {
      clearTimeout(timeoutId);
      setTimeoutId(null);
    }
    setIsEditingFormState(editing);
  };

  const setEditingWithTimeout = (editing: boolean, timeoutMs: number = 1500) => {
    if (editing) {
      setIsEditingForm(true);
    } else {
      // Clear any existing timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      
      // Set a timeout to stop editing after the specified delay
      const newTimeoutId = setTimeout(() => {
        setIsEditingFormState(false);
        setTimeoutId(null);
      }, timeoutMs);
      
      setTimeoutId(newTimeoutId);
    }
  };

  return (
    <UIInteractionContext.Provider value={{
      isEditingForm,
      setIsEditingForm,
      setEditingWithTimeout,
    }}>
      {children}
    </UIInteractionContext.Provider>
  );
}

export function useUIInteraction() {
  const context = useContext(UIInteractionContext);
  if (context === undefined) {
    throw new Error("useUIInteraction must be used within a UIInteractionProvider");
  }
  return context;
}

export function useEditingGuard() {
  const { setEditingWithTimeout } = useUIInteraction();

  const handleFocus = () => {
    setEditingWithTimeout(true);
  };
  const handleBlur = () => {
    setEditingWithTimeout(false);
  };
  const handleKeyDown = () => {
    setEditingWithTimeout(true);
  };

  return {
    onFocus: handleFocus,
    onBlur: handleBlur,
    onKeyDown: handleKeyDown,
  };
}