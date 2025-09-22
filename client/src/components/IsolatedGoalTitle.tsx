import { memo, useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Edit, Save, X } from "lucide-react";

interface IsolatedGoalTitleProps {
  goalId: string;
  initialTitle: string;
  onTitleUpdate: (newTitle: string) => void;
}

export const IsolatedGoalTitle = memo(({ 
  goalId, 
  initialTitle, 
  onTitleUpdate 
}: IsolatedGoalTitleProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(initialTitle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update local state when prop changes
  useEffect(() => {
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleStartEdit = useCallback((e?: React.MouseEvent) => {
    console.log("🎯 CLICK DETECTED - Starting to edit title:", initialTitle);
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setEditedTitle(initialTitle);
    setIsEditing(true);
  }, [initialTitle]);

  const handleCancel = useCallback(() => {
    console.log("❌ Canceling title edit");
    setIsEditing(false);
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleSave = useCallback(async () => {
    if (isSubmitting) return;
    
    const trimmed = editedTitle.trim();
    if (!trimmed || trimmed === initialTitle) {
      setIsEditing(false);
      return;
    }

    console.log("💾 Saving title:", trimmed);
    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/goals/${goalId}`, { title: trimmed });
      
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/goals'] });
      
      // Update parent component
      onTitleUpdate(trimmed);
      
      setIsEditing(false);
      toast({ title: "Goal title updated successfully" });
      
    } catch (error: any) {
      console.error('Title update error:', error);
      toast({ 
        title: "Failed to update title", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [editedTitle, initialTitle, goalId, isSubmitting, onTitleUpdate, queryClient, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isSubmitting) {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  }, [handleSave, handleCancel, isSubmitting]);

  if (isEditing) {
    return (
      <div className="flex items-center gap-2 mb-2">
        <Input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          className="text-3xl font-bold border-2 border-primary/50 focus:border-primary bg-background px-3 py-2"
          placeholder="Enter goal title..."
          data-testid="input-goal-title"
          onKeyDown={handleKeyDown}
          autoFocus
          disabled={isSubmitting}
        />
        <Button 
          size="sm" 
          variant="ghost"
          onClick={handleSave}
          disabled={isSubmitting || !editedTitle.trim()}
          className="h-8 w-8 p-0"
          data-testid="button-save-title"
        >
          <Save className="h-4 w-4" />
        </Button>
        <Button 
          size="sm" 
          variant="ghost"
          onClick={handleCancel}
          disabled={isSubmitting}
          className="h-8 w-8 p-0"
          data-testid="button-cancel-edit-title"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <h1 
      className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2 cursor-pointer hover:text-primary transition-colors flex items-center gap-2 group" 
      onClick={handleStartEdit}
      data-testid="text-goal-title"
      onMouseDown={(e) => console.log("🖱️ MOUSEDOWN on isolated title")}
      onMouseUp={(e) => console.log("🖱️ MOUSEUP on isolated title")}
    >
      {initialTitle}
      <Edit className="h-4 w-4 opacity-0 group-hover:opacity-50 transition-opacity" />
    </h1>
  );
});

IsolatedGoalTitle.displayName = "IsolatedGoalTitle";