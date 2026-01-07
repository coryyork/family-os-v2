import { useState, memo, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Edit, Save, X, Target, Sparkles, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface IsolatedGoalDescriptionProps {
  goalId: string;
  initialDescription: string | undefined;
}

interface SmartAnalysis {
  overall: string;
  specific: { score: 'good' | 'needs_work'; feedback: string };
  measurable: { score: 'good' | 'needs_work'; feedback: string };
  achievable: { score: 'good' | 'needs_work'; feedback: string };
  relevant: { score: 'good' | 'needs_work'; feedback: string };
  timely: { score: 'good' | 'needs_work'; feedback: string };
  suggestions: string[];
}

// Memoized component that's isolated from context re-renders
export const IsolatedGoalDescription = memo(({ goalId, initialDescription }: IsolatedGoalDescriptionProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [description, setDescription] = useState(initialDescription || "");
  const [smartAnalysis, setSmartAnalysis] = useState<SmartAnalysis | null>(null);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Update description mutation
  const updateDescriptionMutation = useMutation({
    mutationFn: async (newDescription: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { description: newDescription });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditing(false);
      toast({ title: "Description updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update description", variant: "destructive" });
    },
  });

  const handleStartEdit = useCallback(() => {
    setIsEditing(true);
    setDescription(initialDescription || "");
  }, [initialDescription]);

  const handleSave = useCallback(() => {
    updateDescriptionMutation.mutate(description);
  }, [description, updateDescriptionMutation]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setDescription(initialDescription || "");
  }, [initialDescription]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDescription(e.target.value);
  }, []);

  const handleSmartReview = useCallback(async () => {
    const currentDescription = initialDescription || "";
    if (!currentDescription.trim()) {
      toast({ 
        title: "No outcome goal to review", 
        description: "Please add an outcome goal description first.",
        variant: "destructive" 
      });
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/ai/smart-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goalDescription: currentDescription, goalId }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to analyze goal');
      }
      
      const analysis = await response.json();
      setSmartAnalysis(analysis);
      setShowAnalysis(true);
    } catch (error) {
      toast({ 
        title: "Failed to analyze goal", 
        description: "Please try again later.",
        variant: "destructive" 
      });
    } finally {
      setIsAnalyzing(false);
    }
  }, [initialDescription, goalId, toast]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Target className="h-5 w-5 text-cyan-400" />
          Full Description
        </CardTitle>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={handleStartEdit}
          data-testid="button-edit-description"
        >
          <Edit className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        {isEditing ? (
          <div className="space-y-4">
            <Textarea
              value={description}
              onChange={handleChange}
              placeholder="Enter goal description..."
              className="min-h-32"
              data-testid="textarea-edit-description"
              autoFocus
            />
            <div className="flex gap-2">
              <Button 
                onClick={handleSave} 
                disabled={updateDescriptionMutation.isPending}
                data-testid="button-save-description"
              >
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
              <Button 
                variant="outline" 
                onClick={handleCancel}
                data-testid="button-cancel-description"
              >
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="prose dark:prose-invert max-w-none">
            <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-goal-description">
              {initialDescription || "No detailed description provided. Click the edit button to add more details about this goal."}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
});

IsolatedGoalDescription.displayName = 'IsolatedGoalDescription';