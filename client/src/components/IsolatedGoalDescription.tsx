import { useState, memo, useCallback, useEffect } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Edit, Save, X, Target, Sparkles, CheckCircle, AlertCircle, Loader2, Plus, Trash2, Lightbulb, ListChecks } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";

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
  
  // Strategies state
  const [strategies, setStrategies] = useState<string[]>([]);
  const [newStrategy, setNewStrategy] = useState("");
  const [isEditingStrategies, setIsEditingStrategies] = useState(false);
  const [strategySuggestions, setStrategySuggestions] = useState<string[]>([]);
  const [isLoadingStrategySuggestions, setIsLoadingStrategySuggestions] = useState(false);
  const [showStrategySuggestions, setShowStrategySuggestions] = useState(false);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch goal strategies from server
  const { data: goalData } = useQuery<any>({
    queryKey: [`/api/goals/${goalId}/details`],
    enabled: !!goalId,
  });

  // Initialize strategies from goal data
  useEffect(() => {
    if (goalData?.strategies) {
      setStrategies(goalData.strategies);
    }
  }, [goalData?.strategies]);

  // Update description mutation
  const updateDescriptionMutation = useMutation({
    mutationFn: async (newDescription: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { description: newDescription });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditing(false);
      toast({ title: "Outcome goal updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update outcome goal", variant: "destructive" });
    },
  });

  // Update strategies mutation
  const updateStrategiesMutation = useMutation({
    mutationFn: async (newStrategies: string[]) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { strategies: newStrategies });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingStrategies(false);
      toast({ title: "Strategies saved successfully" });
    },
    onError: () => {
      toast({ title: "Failed to save strategies", variant: "destructive" });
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

  // Strategy handlers
  const handleAddStrategy = useCallback(() => {
    if (newStrategy.trim()) {
      setStrategies(prev => [...prev, newStrategy.trim()]);
      setNewStrategy("");
    }
  }, [newStrategy]);

  const handleRemoveStrategy = useCallback((index: number) => {
    setStrategies(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleSaveStrategies = useCallback(() => {
    updateStrategiesMutation.mutate(strategies);
  }, [strategies, updateStrategiesMutation]);

  const handleGetStrategySuggestions = useCallback(async () => {
    const currentDescription = initialDescription || "";
    if (!currentDescription.trim()) {
      toast({ 
        title: "No outcome goal defined", 
        description: "Please add an outcome goal first to get strategy suggestions.",
        variant: "destructive" 
      });
      return;
    }

    setIsLoadingStrategySuggestions(true);
    try {
      const response = await fetch('/api/ai/strategy-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          goalDescription: currentDescription, 
          goalId,
          existingStrategies: strategies 
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to get suggestions');
      }
      
      const data = await response.json();
      setStrategySuggestions(data.suggestions || []);
      setShowStrategySuggestions(true);
    } catch (error) {
      toast({ 
        title: "Failed to get suggestions", 
        description: "Please try again later.",
        variant: "destructive" 
      });
    } finally {
      setIsLoadingStrategySuggestions(false);
    }
  }, [initialDescription, goalId, strategies, toast]);

  const handleAddSuggestion = useCallback((suggestion: string) => {
    setStrategies(prev => [...prev, suggestion]);
    setStrategySuggestions(prev => prev.filter(s => s !== suggestion));
  }, []);

  const renderSmartScore = (label: string, data: { score: 'good' | 'needs_work'; feedback: string }) => (
    <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
      <div className="mt-0.5">
        {data.score === 'good' ? (
          <CheckCircle className="h-5 w-5 text-green-500" />
        ) : (
          <AlertCircle className="h-5 w-5 text-amber-500" />
        )}
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-semibold text-gray-900 dark:text-gray-100">{label}</span>
          <Badge variant={data.score === 'good' ? 'default' : 'secondary'} className={data.score === 'good' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}>
            {data.score === 'good' ? 'Good' : 'Needs Work'}
          </Badge>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">{data.feedback}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Outcome Goal Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-cyan-400" />
            Outcome Goal
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleSmartReview}
              disabled={isAnalyzing || !initialDescription?.trim()}
              data-testid="button-smart-review"
            >
              {isAnalyzing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
              )}
              Review SMART
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={handleStartEdit}
              data-testid="button-edit-description"
            >
              <Edit className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isEditing ? (
            <div className="space-y-4">
              <Textarea
                value={description}
                onChange={handleChange}
                placeholder="Define your outcome goal. What specific, measurable result do you want to achieve?"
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
                {initialDescription || "No outcome goal defined. Click the edit button to describe the specific result you want to achieve."}
              </p>
            </div>
          )}

          {/* SMART Analysis Results */}
          {showAnalysis && smartAnalysis && (
            <Collapsible open={showAnalysis} onOpenChange={setShowAnalysis} className="mt-4">
              <CollapsibleTrigger asChild>
                <Button variant="ghost" className="w-full justify-between p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-purple-500" />
                    <span className="font-semibold">SMART Analysis Results</span>
                  </div>
                  <X className="h-4 w-4" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-4 space-y-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                  <p className="text-sm text-blue-900 dark:text-blue-200">{smartAnalysis.overall}</p>
                </div>
                
                <div className="space-y-3">
                  {renderSmartScore('Specific', smartAnalysis.specific)}
                  {renderSmartScore('Measurable', smartAnalysis.measurable)}
                  {renderSmartScore('Achievable', smartAnalysis.achievable)}
                  {renderSmartScore('Relevant', smartAnalysis.relevant)}
                  {renderSmartScore('Timely', smartAnalysis.timely)}
                </div>

                {smartAnalysis.suggestions.length > 0 && (
                  <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                    <h4 className="font-semibold text-amber-900 dark:text-amber-200 mb-2 flex items-center gap-2">
                      <Lightbulb className="h-4 w-4" />
                      Suggestions for Improvement
                    </h4>
                    <ul className="space-y-2">
                      {smartAnalysis.suggestions.map((suggestion, idx) => (
                        <li key={idx} className="text-sm text-amber-800 dark:text-amber-300 flex items-start gap-2">
                          <span className="text-amber-500 mt-1">•</span>
                          {suggestion}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          )}
        </CardContent>
      </Card>

      {/* Strategies Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-emerald-400" />
            Strategies
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleGetStrategySuggestions}
              disabled={isLoadingStrategySuggestions || !initialDescription?.trim()}
              data-testid="button-suggest-strategies"
            >
              {isLoadingStrategySuggestions ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
              )}
              AI Suggest
            </Button>
            {!isEditingStrategies ? (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setIsEditingStrategies(true)}
                data-testid="button-edit-strategies"
              >
                <Edit className="h-4 w-4" />
              </Button>
            ) : (
              <Button 
                variant="default" 
                size="sm" 
                onClick={handleSaveStrategies}
                disabled={updateStrategiesMutation.isPending}
                data-testid="button-save-strategies"
              >
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
            List the key strategies and approaches you'll use to achieve your outcome goal.
          </p>

          {/* Strategy List */}
          {strategies.length > 0 ? (
            <div className="space-y-2 mb-4">
              {strategies.map((strategy, index) => (
                <div 
                  key={index} 
                  className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                  data-testid={`strategy-item-${index}`}
                >
                  <div className="flex items-center justify-center w-6 h-6 bg-emerald-100 dark:bg-emerald-900 rounded-full text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {index + 1}
                  </div>
                  <p className="flex-1 text-gray-700 dark:text-gray-300">{strategy}</p>
                  {isEditingStrategies && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveStrategy(index)}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                      data-testid={`button-remove-strategy-${index}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg mb-4">
              <ListChecks className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No strategies defined yet.</p>
              <p className="text-sm">Add strategies to outline how you'll achieve your goal.</p>
            </div>
          )}

          {/* Add New Strategy */}
          {isEditingStrategies && (
            <div className="flex gap-2">
              <Input
                value={newStrategy}
                onChange={(e) => setNewStrategy(e.target.value)}
                placeholder="Enter a strategy..."
                onKeyDown={(e) => e.key === 'Enter' && handleAddStrategy()}
                data-testid="input-new-strategy"
              />
              <Button onClick={handleAddStrategy} disabled={!newStrategy.trim()} data-testid="button-add-strategy">
                <Plus className="h-4 w-4 mr-2" />
                Add
              </Button>
            </div>
          )}

          {/* AI Strategy Suggestions */}
          {showStrategySuggestions && strategySuggestions.length > 0 && (
            <div className="mt-4 p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-purple-900 dark:text-purple-200 flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  AI-Suggested Strategies
                </h4>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowStrategySuggestions(false)}
                  className="text-purple-600 hover:text-purple-800"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-sm text-purple-700 dark:text-purple-300 mb-3">
                Click to add any of these suggested strategies to your list:
              </p>
              <div className="space-y-2">
                {strategySuggestions.map((suggestion, idx) => (
                  <div 
                    key={idx}
                    className="flex items-start gap-3 p-3 bg-white dark:bg-gray-800 rounded-lg border border-purple-200 dark:border-purple-800 cursor-pointer hover:border-purple-400 dark:hover:border-purple-600 transition-colors"
                    onClick={() => handleAddSuggestion(suggestion)}
                    data-testid={`strategy-suggestion-${idx}`}
                  >
                    <Plus className="h-4 w-4 text-purple-500 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-gray-700 dark:text-gray-300">{suggestion}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
});

IsolatedGoalDescription.displayName = 'IsolatedGoalDescription';
