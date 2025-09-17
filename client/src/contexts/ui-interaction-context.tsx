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
    console.log('🔄 UIInteractionContext: setIsEditingForm called', { editing, currentState: isEditingForm });
    // Clear any existing timeout
    if (timeoutId) {
      clearTimeout(timeoutId);
      setTimeoutId(null);
    }
    setIsEditingFormState(editing);
    console.log('🔄 UIInteractionContext: isEditingForm updated to', editing);
  };

  const setEditingWithTimeout = (editing: boolean, timeoutMs: number = 1500) => {
    console.log('📝 UIInteraction: setEditingWithTimeout called', { editing, timeoutMs, currentState: isEditingForm });
    if (editing) {
      console.log('📝 UIInteraction: Setting editing to TRUE');
      setIsEditingForm(true);
    } else {
      // Clear any existing timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      
      // Set a timeout to stop editing after the specified delay
      const newTimeoutId = setTimeout(() => {
        console.log('📝 UIInteraction: Timeout completed - setting editing to FALSE');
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
    console.log('🔍 EditingGuard: Input focused - setting editing to true');
    setEditingWithTimeout(true);
  };
  const handleBlur = () => {
    console.log('🔍 EditingGuard: Input blurred - setting editing to false with timeout');
    setEditingWithTimeout(false);
  };
  const handleKeyDown = () => {
    console.log('🔍 EditingGuard: Key pressed - setting editing to true');
    setEditingWithTimeout(true);
  };

  return {
    onFocus: handleFocus,
    onBlur: handleBlur,
    onKeyDown: handleKeyDown,
  };
}