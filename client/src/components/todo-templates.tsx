import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  CheckSquare, Users, TrendingUp, Sparkles, Plus, X, Trash2, 
  Library, Loader2, GripVertical, Edit2, Save, ChevronDown, ChevronUp,
  Lightbulb, ArrowUpDown, Target, Zap, Shield, Globe, Send, ExternalLink, 
  Paperclip, RefreshCw, AlertCircle, ListChecks, ImagePlus, Presentation,
  MoreVertical, Check, Merge, Skull, Undo2, Vote, Copy, Link, ClipboardList,
  CircleDot, ToggleLeft, FileText, Eye, EyeOff, AlertTriangle, ListTodo, Goal
} from "lucide-react";
import { useLocation } from "wouter";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { TodoTemplate, TodoTemplateAssignmentWithTemplate, TodoIceIdeaWithAuthor, TodoAiResearchQueryWithAuthor, TodoFile, TodoVotingOptionWithDetails, Quiz, QuizQuestion, QuizResponse } from "@shared/schema";
import { Switch } from "@/components/ui/switch";

interface TemplateLibraryDialogProps {
  todoId: string;
  isOpen: boolean;
  onClose: () => void;
  appliedTemplates: TodoTemplateAssignmentWithTemplate[];
}

const iconMap: Record<string, any> = {
  CheckSquare,
  Users,
  TrendingUp,
  Sparkles,
  Lightbulb,
  Globe,
  ListChecks,
  ImagePlus,
  Presentation,
  Vote,
  ClipboardList,
};

const categoryColors: Record<string, string> = {
  productivity: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  collaboration: "bg-green-500/10 text-green-600 dark:text-green-400",
  analytics: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  ai: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
};

export function TemplateLibraryDialog({ todoId, isOpen, onClose, appliedTemplates }: TemplateLibraryDialogProps) {
  const { toast } = useToast();
  
  const { data: templates, isLoading } = useQuery<TodoTemplate[]>({
    queryKey: ["/api/todo-templates"],
    enabled: isOpen,
  });

  const applyTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const res = await apiRequest("POST", `/api/todos/${todoId}/templates/${templateId}`, {});
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "templates"] });
      toast({
        title: "Template applied",
        description: `${data.template?.name || "Template"} has been added to this todo.`,
      });
      onClose();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to apply template",
        variant: "destructive",
      });
    },
  });

  const appliedTemplateIds = appliedTemplates.map(a => a.templateId);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Library className="h-5 w-5" />
            Templates Library
          </DialogTitle>
          <DialogDescription>
            Add powerful tools and features to enhance this todo
          </DialogDescription>
        </DialogHeader>
        
        <ScrollArea className="h-[400px] pr-4">
          {isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="grid gap-4">
              {templates?.map((template) => {
                const IconComponent = iconMap[template.icon] || CheckSquare;
                const isApplied = appliedTemplateIds.includes(template.id);
                
                return (
                  <Card 
                    key={template.id} 
                    className={`transition-all ${isApplied ? 'opacity-60 border-green-500/50' : 'hover:border-primary/50 cursor-pointer'}`}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-primary/10">
                            <IconComponent className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <CardTitle className="text-base">{template.name}</CardTitle>
                            <Badge 
                              variant="secondary" 
                              className={`mt-1 text-xs ${categoryColors[template.category || 'productivity']}`}
                            >
                              {template.category}
                            </Badge>
                          </div>
                        </div>
                        {isApplied ? (
                          <Badge variant="secondary" className="bg-green-500/10 text-green-600">
                            Applied
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => applyTemplateMutation.mutate(template.id)}
                            disabled={applyTemplateMutation.isPending}
                            data-testid={`button-apply-template-${template.slug}`}
                          >
                            {applyTemplateMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <Plus className="h-4 w-4 mr-1" />
                                Apply
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <CardDescription className="text-sm">
                        {template.description}
                      </CardDescription>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

interface IceFrameworkTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  todoId: string;
  teamId?: string;
  onRemove: () => void;
}

export function IceFrameworkTemplate({ assignment, todoId, teamId, onRemove }: IceFrameworkTemplateProps) {
  const { toast } = useToast();
  const [isExpanded, setIsExpanded] = useState(true);
  const [newIdeaText, setNewIdeaText] = useState("");
  const [sortByScore, setSortByScore] = useState(false);
  const [hideKilled, setHideKilled] = useState(false);
  const [combiningIdea, setCombiningIdea] = useState<TodoIceIdeaWithAuthor | null>(null);
  const [keepDialogIdea, setKeepDialogIdea] = useState<TodoIceIdeaWithAuthor | null>(null);

  const { data: ideas = [], isLoading, refetch } = useQuery<TodoIceIdeaWithAuthor[]>({
    queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"],
    refetchInterval: 5000,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      refetch();
    }, 3000);
    return () => clearInterval(interval);
  }, [refetch]);

  const createIdeaMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await apiRequest("POST", `/api/todo-template-assignments/${assignment.id}/ice-ideas`, { content });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"] });
      setNewIdeaText("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to add idea",
        variant: "destructive",
      });
    },
  });

  const updateIdeaMutation = useMutation({
    mutationFn: async ({ ideaId, updates }: { ideaId: string; updates: any }) => {
      const res = await apiRequest("PATCH", `/api/ice-ideas/${ideaId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to update idea",
        variant: "destructive",
      });
    },
  });

  const deleteIdeaMutation = useMutation({
    mutationFn: async (ideaId: string) => {
      const res = await apiRequest("DELETE", `/api/ice-ideas/${ideaId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to delete idea",
        variant: "destructive",
      });
    },
  });

  const keepIdeaMutation = useMutation({
    mutationFn: async (idea: TodoIceIdeaWithAuthor) => {
      const res = await apiRequest("POST", `/api/ice-ideas/${idea.id}/keep`, { todoId });
      return await res.json();
    },
    onSuccess: (newTodo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos"] });
      toast({
        title: "Todo Created",
        description: `Created todo "${newTodo.title}" from idea`,
      });
      setKeepDialogIdea(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create todo from idea",
        variant: "destructive",
      });
    },
  });

  const combineIdeasMutation = useMutation({
    mutationFn: async ({ sourceId, targetId }: { sourceId: string; targetId: string }) => {
      const res = await apiRequest("POST", `/api/ice-ideas/${sourceId}/combine/${targetId}`, {});
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ice-ideas"] });
      toast({
        title: "Ideas Combined",
        description: "The ideas have been merged successfully",
      });
      setCombiningIdea(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to combine ideas",
        variant: "destructive",
      });
    },
  });

  const addIdea = () => {
    if (!newIdeaText.trim()) return;
    createIdeaMutation.mutate(newIdeaText.trim());
  };

  const displayIdeas = useMemo(() => {
    let ideasList = ideas || [];
    
    // Filter out killed ideas if hideKilled is true
    if (hideKilled) {
      ideasList = ideasList.filter(idea => !idea.killed);
    }
    
    // Sort: killed ideas go to bottom, then by score or date
    const sortedList = [...ideasList].sort((a, b) => {
      // Killed ideas always go to bottom
      if (a.killed && !b.killed) return 1;
      if (!a.killed && b.killed) return -1;
      
      // Within same killed status, sort by score or date
      if (sortByScore) {
        return b.totalScore - a.totalScore;
      }
      return 0; // Keep original order (by date from API)
    });
    
    return sortedList;
  }, [ideas, sortByScore, hideKilled]);
  
  const killedCount = useMemo(() => {
    return (ideas || []).filter(idea => idea.killed).length;
  }, [ideas]);

  const getInitials = (name: string) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';
  };

  return (
    <Card className="border-yellow-500/30 bg-yellow-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-yellow-500" />
            <CardTitle className="text-sm font-medium">ICE Framework</CardTitle>
            <Badge variant="secondary" className="text-xs">
              {ideas?.length || 0} ideas
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            {killedCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1"
                onClick={() => setHideKilled(!hideKilled)}
                title={hideKilled ? "Show killed ideas" : "Hide killed ideas"}
                data-testid="button-toggle-killed-visibility"
              >
                {hideKilled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span className="text-red-500">{killedCount}</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setSortByScore(!sortByScore)}
              title={sortByScore ? "Show by date" : "Sort by score"}
              data-testid="button-sort-ice-ideas"
            >
              <ArrowUpDown className={`h-4 w-4 ${sortByScore ? 'text-yellow-500' : ''}`} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-ice-framework"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Add ideas and score them on Impact, Confidence & Ease to prioritize
        </p>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Add a new idea..."
              value={newIdeaText}
              onChange={(e) => setNewIdeaText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !createIdeaMutation.isPending && addIdea()}
              className="h-9 text-sm"
              data-testid="input-new-ice-idea"
            />
            <Button 
              size="sm" 
              onClick={addIdea} 
              className="h-9" 
              disabled={createIdeaMutation.isPending || !newIdeaText.trim()}
              data-testid="button-add-ice-idea"
            >
              {createIdeaMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
            </Button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : displayIdeas.length === 0 ? (
            <p className="text-sm text-muted-foreground italic text-center py-4">
              No ideas yet. Add your first idea above!
            </p>
          ) : (
            <div className="space-y-3">
              {displayIdeas.map((idea) => (
                <IceIdeaCard
                  key={idea.id}
                  idea={idea}
                  allIdeas={ideas}
                  combiningIdea={combiningIdea}
                  onUpdate={(updates) => updateIdeaMutation.mutate({ ideaId: idea.id, updates })}
                  onKeep={() => setKeepDialogIdea(idea)}
                  onCombineStart={() => setCombiningIdea(idea)}
                  onCombineWith={(targetId) => combineIdeasMutation.mutate({ sourceId: idea.id, targetId })}
                  onCombineCancel={() => setCombiningIdea(null)}
                  getInitials={getInitials}
                  isUpdating={updateIdeaMutation.isPending}
                  teamId={teamId}
                  todoId={todoId}
                  assignmentId={assignment.id}
                />
              ))}
            </div>
          )}
        </CardContent>
      )}

      {/* Keep Dialog - Confirm creating todo from idea */}
      <AlertDialog open={!!keepDialogIdea} onOpenChange={(open) => !open && setKeepDialogIdea(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create Todo from Idea</AlertDialogTitle>
            <AlertDialogDescription>
              This will create a new todo with the title "{keepDialogIdea?.content}" and remove the idea from the ICE Framework list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-keep">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => keepDialogIdea && keepIdeaMutation.mutate(keepDialogIdea)}
              disabled={keepIdeaMutation.isPending}
              data-testid="button-confirm-keep"
            >
              {keepIdeaMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Check className="h-4 w-4 mr-2" />
              )}
              Create Todo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

interface IceIdeaCardProps {
  idea: TodoIceIdeaWithAuthor;
  allIdeas: TodoIceIdeaWithAuthor[];
  combiningIdea: TodoIceIdeaWithAuthor | null;
  onUpdate: (updates: { impact?: number; confidence?: number; ease?: number; killed?: boolean; content?: string; linkedItemType?: string; linkedItemId?: string }) => void;
  onKeep: () => void;
  onCombineStart: () => void;
  onCombineWith: (targetId: string) => void;
  onCombineCancel: () => void;
  getInitials: (name: string) => string;
  isUpdating?: boolean;
  teamId?: string;
  todoId: string;
  assignmentId: string;
}

function IceIdeaCard({ 
  idea, 
  allIdeas,
  combiningIdea,
  onUpdate, 
  onKeep,
  onCombineStart,
  onCombineWith,
  onCombineCancel,
  getInitials,
  isUpdating,
  teamId,
  todoId,
  assignmentId
}: IceIdeaCardProps) {
  const [localImpact, setLocalImpact] = useState(idea.impact);
  const [localConfidence, setLocalConfidence] = useState(idea.confidence);
  const [localEase, setLocalEase] = useState(idea.ease);
  const [showSliders, setShowSliders] = useState(true);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState(idea.content);
  const [convertDialogType, setConvertDialogType] = useState<'issue' | 'todo' | 'goal' | null>(null);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Mutations for converting ideas
  const convertToIssueMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/ice-ideas/${idea.id}/convert-to-issue`, { 
        title: idea.content,
        teamId 
      });
      return await res.json();
    },
    onSuccess: (newIssue) => {
      onUpdate({ linkedItemType: 'issue', linkedItemId: newIssue.id });
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignmentId, "ice-ideas"] });
      queryClient.invalidateQueries({ queryKey: ["/api/issues"] });
      toast({
        title: "Issue Created",
        description: `Created issue "${newIssue.title}" from idea`,
      });
      setConvertDialogType(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create issue",
        variant: "destructive",
      });
    },
  });

  const convertToTodoMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/ice-ideas/${idea.id}/convert-to-todo`, { 
        title: idea.content,
        teamId 
      });
      return await res.json();
    },
    onSuccess: (newTodo) => {
      onUpdate({ linkedItemType: 'todo', linkedItemId: newTodo.id });
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignmentId, "ice-ideas"] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos"] });
      toast({
        title: "Todo Created",
        description: `Created todo "${newTodo.title}" from idea`,
      });
      setConvertDialogType(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  const convertToGoalMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/ice-ideas/${idea.id}/convert-to-goal`, { 
        title: idea.content,
        teamId 
      });
      return await res.json();
    },
    onSuccess: (newGoal) => {
      onUpdate({ linkedItemType: 'goal', linkedItemId: newGoal.id });
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignmentId, "ice-ideas"] });
      queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
      toast({
        title: "Goal Created",
        description: `Created goal "${newGoal.title}" from idea`,
      });
      setConvertDialogType(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create goal",
        variant: "destructive",
      });
    },
  });

  const handleNavigateToLinkedItem = () => {
    const linkedType = (idea as any).linkedItemType;
    const linkedId = (idea as any).linkedItemId;
    if (linkedType && linkedId) {
      if (linkedType === 'issue') setLocation(`/issues/${linkedId}`);
      else if (linkedType === 'todo') setLocation(`/todos/${linkedId}`);
      else if (linkedType === 'goal') setLocation(`/goals/${linkedId}`);
    }
  };

  useEffect(() => {
    setLocalImpact(idea.impact);
    setLocalConfidence(idea.confidence);
    setLocalEase(idea.ease);
    setEditedTitle(idea.content);
  }, [idea.impact, idea.confidence, idea.ease, idea.content]);

  const handleSliderChange = useCallback((field: 'impact' | 'confidence' | 'ease', value: number[]) => {
    const newValue = value[0];
    if (field === 'impact') setLocalImpact(newValue);
    if (field === 'confidence') setLocalConfidence(newValue);
    if (field === 'ease') setLocalEase(newValue);
  }, []);

  const handleSliderCommit = useCallback((field: 'impact' | 'confidence' | 'ease', value: number[]) => {
    onUpdate({ [field]: value[0] });
  }, [onUpdate]);

  const totalScore = localImpact + localConfidence + localEase;
  const isSelectingCombineTarget = combiningIdea && combiningIdea.id !== idea.id;
  const isThisIdeaCombining = combiningIdea?.id === idea.id;
  const otherIdeas = allIdeas.filter(i => i.id !== idea.id);

  return (
    <div 
      className={`p-4 rounded-lg border space-y-4 group transition-all ${
        idea.killed
          ? 'bg-red-500/10 border-red-500/30 dark:bg-red-900/20'
          : isSelectingCombineTarget 
            ? 'border-blue-500 bg-blue-500/5 cursor-pointer hover:bg-blue-500/10' 
            : isThisIdeaCombining 
              ? 'border-yellow-500 bg-yellow-500/10' 
              : 'bg-background border-border/50'
      }`} 
      data-testid={`ice-idea-${idea.id}`}
      onClick={isSelectingCombineTarget ? () => onCombineWith(idea.id) : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <Avatar className="h-8 w-8 flex-shrink-0">
            <AvatarImage src={idea.author?.profilePhotoPath || undefined} />
            <AvatarFallback className="text-xs">{getInitials(idea.author?.name || '')}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            {isEditingTitle ? (
              <Input
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                onBlur={() => {
                  if (editedTitle.trim() && editedTitle !== idea.content) {
                    onUpdate({ content: editedTitle.trim() });
                  }
                  setIsEditingTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (editedTitle.trim() && editedTitle !== idea.content) {
                      onUpdate({ content: editedTitle.trim() });
                    }
                    setIsEditingTitle(false);
                  }
                  if (e.key === 'Escape') {
                    setEditedTitle(idea.content);
                    setIsEditingTitle(false);
                  }
                }}
                className="h-7 text-sm font-medium"
                autoFocus
                onClick={(e) => e.stopPropagation()}
                data-testid={`input-edit-idea-${idea.id}`}
              />
            ) : (
              <p 
                className={`text-sm font-medium break-words cursor-pointer hover:text-primary ${idea.killed ? 'line-through text-muted-foreground' : ''}`}
                onClick={(e) => { e.stopPropagation(); setIsEditingTitle(true); }}
                title="Click to edit"
                data-testid={`idea-title-${idea.id}`}
              >
                {idea.content}
              </p>
            )}
            <p className="text-xs text-muted-foreground mt-1">{idea.author?.name}</p>
            {/* Linked item badge */}
            {(idea as any).linkedItemType && (idea as any).linkedItemId && (
              <button
                onClick={(e) => { e.stopPropagation(); handleNavigateToLinkedItem(); }}
                className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity"
                style={{
                  backgroundColor: (idea as any).linkedItemType === 'issue' ? 'rgb(254 215 170)' : 
                    (idea as any).linkedItemType === 'todo' ? 'rgb(191 219 254)' : 'rgb(233 213 255)',
                  color: (idea as any).linkedItemType === 'issue' ? 'rgb(194 65 12)' : 
                    (idea as any).linkedItemType === 'todo' ? 'rgb(29 78 216)' : 'rgb(126 34 206)'
                }}
              >
                {(idea as any).linkedItemType === 'issue' && <AlertTriangle className="h-3 w-3" />}
                {(idea as any).linkedItemType === 'todo' && <ListTodo className="h-3 w-3" />}
                {(idea as any).linkedItemType === 'goal' && <Target className="h-3 w-3" />}
                <span>View {(idea as any).linkedItemType}</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge 
            variant="secondary" 
            className="bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 font-bold text-sm px-3 py-1 cursor-pointer hover:bg-yellow-500/30"
            data-testid={`ice-score-${idea.id}`}
            onClick={(e) => { e.stopPropagation(); setShowSliders(!showSliders); }}
            title={showSliders ? "Click to hide sliders" : "Click to show sliders"}
          >
            {showSliders ? <ChevronUp className="h-3 w-3 mr-1 inline" /> : <ChevronDown className="h-3 w-3 mr-1 inline" />}
            {totalScore}/30
          </Badge>
          
          {isSelectingCombineTarget ? (
            <Badge className="bg-blue-500 text-white text-xs">
              <Merge className="h-3 w-3 mr-1" />
              Click to merge
            </Badge>
          ) : isThisIdeaCombining ? (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => { e.stopPropagation(); onCombineCancel(); }}
              className="h-7 text-xs"
              data-testid={`button-cancel-combine-${idea.id}`}
            >
              Cancel
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  data-testid={`button-actions-${idea.id}`}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem 
                  onClick={onKeep}
                  className="text-green-600"
                  data-testid={`button-keep-${idea.id}`}
                >
                  <Check className="h-4 w-4 mr-2" />
                  Keep (Create Todo)
                </DropdownMenuItem>
                {otherIdeas.length > 0 && (
                  <DropdownMenuItem 
                    onClick={onCombineStart}
                    className="text-blue-600"
                    data-testid={`button-combine-${idea.id}`}
                  >
                    <Merge className="h-4 w-4 mr-2" />
                    Combine with another
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem 
                  onClick={() => setConvertDialogType('issue')}
                  className="text-orange-600"
                  data-testid={`button-convert-issue-${idea.id}`}
                >
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Convert to Issue
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => setConvertDialogType('todo')}
                  className="text-blue-600"
                  data-testid={`button-convert-todo-${idea.id}`}
                >
                  <ListTodo className="h-4 w-4 mr-2" />
                  Convert to Todo
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => setConvertDialogType('goal')}
                  className="text-purple-600"
                  data-testid={`button-convert-goal-${idea.id}`}
                >
                  <Target className="h-4 w-4 mr-2" />
                  Convert to Goal
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {idea.killed ? (
                  <DropdownMenuItem 
                    onClick={() => onUpdate({ killed: false })}
                    className="text-green-600"
                    disabled={isUpdating}
                    data-testid={`button-unkill-${idea.id}`}
                  >
                    <Undo2 className="h-4 w-4 mr-2" />
                    Unkill (Restore)
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem 
                    onClick={() => onUpdate({ killed: true })}
                    className="text-destructive"
                    disabled={isUpdating}
                    data-testid={`button-kill-${idea.id}`}
                  >
                    <Skull className="h-4 w-4 mr-2" />
                    Kill
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {isThisIdeaCombining && otherIdeas.length > 0 && (
        <div className="bg-yellow-500/10 rounded-md p-3 text-sm">
          <p className="text-yellow-700 dark:text-yellow-400 font-medium mb-1">
            Select another idea to combine with
          </p>
          <p className="text-xs text-muted-foreground">
            Click on another idea card to merge them together
          </p>
        </div>
      )}

      {showSliders && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-blue-500" />
                <Label className="text-xs font-medium">Impact</Label>
              </div>
              <span className="text-sm font-bold text-blue-500">{localImpact}</span>
            </div>
            <Slider
              value={[localImpact]}
              onValueChange={(v) => handleSliderChange('impact', v)}
              onValueCommit={(v) => handleSliderCommit('impact', v)}
              min={1}
              max={10}
              step={1}
              className="h-2"
              data-testid={`slider-impact-${idea.id}`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-green-500" />
                <Label className="text-xs font-medium">Confidence</Label>
              </div>
              <span className="text-sm font-bold text-green-500">{localConfidence}</span>
            </div>
            <Slider
              value={[localConfidence]}
              onValueChange={(v) => handleSliderChange('confidence', v)}
              onValueCommit={(v) => handleSliderCommit('confidence', v)}
              min={1}
              max={10}
              step={1}
              className="h-2"
              data-testid={`slider-confidence-${idea.id}`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-purple-500" />
                <Label className="text-xs font-medium">Ease</Label>
              </div>
              <span className="text-sm font-bold text-purple-500">{localEase}</span>
            </div>
            <Slider
              value={[localEase]}
              onValueChange={(v) => handleSliderChange('ease', v)}
              onValueCommit={(v) => handleSliderCommit('ease', v)}
              min={1}
              max={10}
              step={1}
              className="h-2"
              data-testid={`slider-ease-${idea.id}`}
            />
          </div>
        </div>
      )}

      {/* Conversion Dialogs */}
      <AlertDialog open={convertDialogType !== null} onOpenChange={(open) => !open && setConvertDialogType(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {convertDialogType === 'issue' && 'Create Issue from Idea'}
              {convertDialogType === 'todo' && 'Create Todo from Idea'}
              {convertDialogType === 'goal' && 'Create Goal from Idea'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will create a new {convertDialogType} with the title "{idea.content}". The idea will remain on the list with a link to the created item.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid={`button-cancel-convert-${idea.id}`}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (convertDialogType === 'issue') convertToIssueMutation.mutate();
                else if (convertDialogType === 'todo') convertToTodoMutation.mutate();
                else if (convertDialogType === 'goal') convertToGoalMutation.mutate();
              }}
              disabled={convertToIssueMutation.isPending || convertToTodoMutation.isPending || convertToGoalMutation.isPending}
              data-testid={`button-confirm-convert-${idea.id}`}
              className={
                convertDialogType === 'issue' ? 'bg-orange-600 hover:bg-orange-700' :
                convertDialogType === 'todo' ? 'bg-blue-600 hover:bg-blue-700' :
                'bg-purple-600 hover:bg-purple-700'
              }
            >
              {(convertToIssueMutation.isPending || convertToTodoMutation.isPending || convertToGoalMutation.isPending) ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <>
                  {convertDialogType === 'issue' && <AlertTriangle className="h-4 w-4 mr-2" />}
                  {convertDialogType === 'todo' && <ListTodo className="h-4 w-4 mr-2" />}
                  {convertDialogType === 'goal' && <Target className="h-4 w-4 mr-2" />}
                </>
              )}
              Create {convertDialogType?.charAt(0).toUpperCase()}{convertDialogType?.slice(1)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface MeetingNotesConfig {
  agenda?: string;
  attendees?: string[];
  discussionPoints?: string[];
  actionItems?: string[];
  decisions?: string;
}

interface MeetingNotesTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function MeetingNotesTemplate({ assignment, onUpdate, onRemove }: MeetingNotesTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const config = (assignment.config || {}) as MeetingNotesConfig;

  const updateField = (field: keyof MeetingNotesConfig, value: any) => {
    onUpdate({ ...config, [field]: value });
  };

  return (
    <Card className="border-green-500/30 bg-green-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-green-500" />
            <CardTitle className="text-sm font-medium">Meeting Notes</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-meeting-notes"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Agenda</Label>
            <Textarea
              placeholder="Meeting agenda..."
              value={config.agenda || ""}
              onChange={(e) => updateField("agenda", e.target.value)}
              className="min-h-[60px] text-sm"
              data-testid="textarea-meeting-agenda"
            />
          </div>
          
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Discussion Points</Label>
            <Textarea
              placeholder="Key discussion points..."
              value={config.discussionPoints?.join("\n") || ""}
              onChange={(e) => updateField("discussionPoints", e.target.value.split("\n").filter(Boolean))}
              className="min-h-[60px] text-sm"
              data-testid="textarea-discussion-points"
            />
          </div>
          
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Decisions Made</Label>
            <Textarea
              placeholder="Decisions and outcomes..."
              value={config.decisions || ""}
              onChange={(e) => updateField("decisions", e.target.value)}
              className="min-h-[60px] text-sm"
              data-testid="textarea-decisions"
            />
          </div>
        </CardContent>
      )}
    </Card>
  );
}

interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

interface ChecklistConfig {
  items: ChecklistItem[];
}

interface ChecklistTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function ChecklistTemplate({ assignment, onUpdate, onRemove }: ChecklistTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [newItemText, setNewItemText] = useState("");
  const config = (assignment.config || { items: [] }) as ChecklistConfig;
  const items = config.items || [];
  
  const completedCount = items.filter(item => item.completed).length;
  const progress = items.length > 0 ? (completedCount / items.length) * 100 : 0;

  const addItem = () => {
    if (!newItemText.trim()) return;
    const newItem: ChecklistItem = {
      id: crypto.randomUUID(),
      text: newItemText.trim(),
      completed: false
    };
    onUpdate({ items: [...items, newItem] });
    setNewItemText("");
  };

  const toggleItem = (itemId: string) => {
    const updatedItems = items.map(item =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    onUpdate({ items: updatedItems });
  };

  const deleteItem = (itemId: string) => {
    const updatedItems = items.filter(item => item.id !== itemId);
    onUpdate({ items: updatedItems });
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addItem();
    }
  };

  return (
    <Card className="border-blue-500/30 bg-blue-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-blue-500" />
            <CardTitle className="text-sm font-medium">Checklist</CardTitle>
            {items.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {completedCount}/{items.length}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-checklist"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {items.length > 0 && (
          <Progress value={progress} className="h-1.5 mt-2" />
        )}
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="Add a checklist item..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyPress={handleKeyPress}
              className="h-8 text-sm flex-1"
              data-testid="input-checklist-new-item"
            />
            <Button
              size="sm"
              onClick={addItem}
              disabled={!newItemText.trim()}
              className="h-8"
              data-testid="button-add-checklist-item"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          
          {items.length > 0 && (
            <div className="space-y-1">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 group p-2 rounded-md hover:bg-muted/50"
                >
                  <Checkbox
                    checked={item.completed}
                    onCheckedChange={() => toggleItem(item.id)}
                    data-testid={`checkbox-item-${item.id}`}
                  />
                  <span
                    className={`flex-1 text-sm ${
                      item.completed ? 'line-through text-muted-foreground' : ''
                    }`}
                  >
                    {item.text}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                    onClick={() => deleteItem(item.id)}
                    data-testid={`button-delete-item-${item.id}`}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          
          {items.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-2">
              No items yet. Add your first checklist item above.
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}

interface MetricTrackerConfig {
  metricName?: string;
  targetValue?: number;
  currentValue?: number;
  unit?: string;
  notes?: string;
}

interface MetricTrackerTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function MetricTrackerTemplate({ assignment, onUpdate, onRemove }: MetricTrackerTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const config = (assignment.config || {}) as MetricTrackerConfig;
  
  const progress = config.targetValue && config.currentValue 
    ? Math.min((config.currentValue / config.targetValue) * 100, 100) 
    : 0;

  const updateField = (field: keyof MetricTrackerConfig, value: any) => {
    onUpdate({ ...config, [field]: value });
  };

  return (
    <Card className="border-purple-500/30 bg-purple-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-purple-500" />
            <CardTitle className="text-sm font-medium">Metric Tracker</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-metric-tracker"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Metric Name</Label>
              <Input
                placeholder="e.g., Sales Target"
                value={config.metricName || ""}
                onChange={(e) => updateField("metricName", e.target.value)}
                className="h-8 text-sm"
                data-testid="input-metric-name"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Unit</Label>
              <Input
                placeholder="e.g., $, %, units"
                value={config.unit || ""}
                onChange={(e) => updateField("unit", e.target.value)}
                className="h-8 text-sm"
                data-testid="input-metric-unit"
              />
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Target Value</Label>
              <Input
                type="number"
                placeholder="100"
                value={config.targetValue || ""}
                onChange={(e) => updateField("targetValue", parseFloat(e.target.value) || 0)}
                className="h-8 text-sm"
                data-testid="input-target-value"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Current Value</Label>
              <Input
                type="number"
                placeholder="0"
                value={config.currentValue || ""}
                onChange={(e) => updateField("currentValue", parseFloat(e.target.value) || 0)}
                className="h-8 text-sm"
                data-testid="input-current-value"
              />
            </div>
          </div>
          
          {config.targetValue && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Progress</span>
                <span>{progress.toFixed(0)}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          )}
          
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Notes</Label>
            <Textarea
              placeholder="Additional notes..."
              value={config.notes || ""}
              onChange={(e) => updateField("notes", e.target.value)}
              className="min-h-[40px] text-sm"
              data-testid="textarea-metric-notes"
            />
          </div>
        </CardContent>
      )}
    </Card>
  );
}

interface AIAssistantConfig {
  prompts?: { id: string; text: string; response?: string }[];
  context?: string;
}

interface AIAssistantTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function AIAssistantTemplate({ assignment, onUpdate, onRemove }: AIAssistantTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [newPrompt, setNewPrompt] = useState("");
  const config = (assignment.config || {}) as AIAssistantConfig;
  const prompts = config.prompts || [];

  const addPrompt = () => {
    if (!newPrompt.trim()) return;
    const prompt = {
      id: crypto.randomUUID(),
      text: newPrompt.trim(),
    };
    onUpdate({ ...config, prompts: [...prompts, prompt] });
    setNewPrompt("");
  };

  const removePrompt = (id: string) => {
    onUpdate({ ...config, prompts: prompts.filter(p => p.id !== id) });
  };

  return (
    <Card className="border-amber-500/30 bg-amber-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <CardTitle className="text-sm font-medium">AI Prompt Assistant</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-ai-assistant"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Context for AI</Label>
            <Textarea
              placeholder="Provide context about this task for better AI suggestions..."
              value={config.context || ""}
              onChange={(e) => onUpdate({ ...config, context: e.target.value })}
              className="min-h-[60px] text-sm"
              data-testid="textarea-ai-context"
            />
          </div>
          
          <Separator />
          
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Saved Prompts</Label>
            {prompts.length > 0 ? (
              <div className="space-y-2">
                {prompts.map((prompt) => (
                  <div key={prompt.id} className="flex items-start gap-2 p-2 bg-background rounded-md">
                    <div className="flex-1 text-sm">{prompt.text}</div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => removePrompt(prompt.id)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">No saved prompts yet</p>
            )}
          </div>
          
          <div className="flex gap-2">
            <Input
              placeholder="Save a prompt for this task..."
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPrompt()}
              className="h-8 text-sm"
              data-testid="input-new-ai-prompt"
            />
            <Button size="sm" onClick={addPrompt} className="h-8" data-testid="button-add-ai-prompt">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// AI Research Agent Template - Uses Perplexity for web research with attachment context
interface AiResearchAgentTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  todoId: string;
  onRemove: () => void;
}

interface TodoContext {
  id: string;
  title: string;
  description?: string | null;
  goalId?: string | null;
  issueId?: string | null;
}

interface GoalContext {
  id: string;
  title: string;
  description?: string | null;
}

interface IssueContext {
  id: string;
  title: string;
  description?: string | null;
}

// Generate a suggested research prompt based on todo context
function generateSuggestedPrompt(
  todo: TodoContext | undefined,
  goal: GoalContext | undefined,
  issue: IssueContext | undefined
): string {
  if (!todo) return "";

  const parts: string[] = [];
  
  // Add main research context from todo
  parts.push(`Research about: "${todo.title}"`);
  
  if (todo.description) {
    parts.push(`\nContext: ${todo.description}`);
  }
  
  // Add goal context if available
  if (goal) {
    parts.push(`\nThis is related to goal: "${goal.title}"`);
    if (goal.description) {
      parts.push(`Goal details: ${goal.description}`);
    }
  }
  
  // Add issue context if available
  if (issue) {
    parts.push(`\nThis is to help resolve issue: "${issue.title}"`);
    if (issue.description) {
      parts.push(`Issue details: ${issue.description}`);
    }
  }
  
  // Add helpful instruction
  parts.push("\n\nPlease provide actionable insights, best practices, and relevant resources.");
  
  return parts.join("");
}

export function AiResearchAgentTemplate({ assignment, todoId, onRemove }: AiResearchAgentTemplateProps) {
  const { toast } = useToast();
  const [isExpanded, setIsExpanded] = useState(true);
  const [query, setQuery] = useState("");
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [pollingQueryId, setPollingQueryId] = useState<string | null>(null);
  const [hasSuggestedPrompt, setHasSuggestedPrompt] = useState(false);

  // Fetch todo data for context - use explicit queryFn to ensure it fetches
  const { data: todo, isLoading: todoLoading } = useQuery<TodoContext>({
    queryKey: ["/api/todos", todoId],
    queryFn: () => fetch(`/api/todos/${todoId}`).then(res => res.json()),
  });

  // Fetch related goal if todo has goalId
  const { data: goal, isLoading: goalLoading } = useQuery<GoalContext>({
    queryKey: ["/api/goals", todo?.goalId],
    queryFn: () => fetch(`/api/goals/${todo?.goalId}`).then(res => res.json()),
    enabled: !!todo?.goalId,
  });

  // Fetch related issue if todo has issueId
  const { data: issue, isLoading: issueLoading } = useQuery<IssueContext>({
    queryKey: ["/api/issues", todo?.issueId],
    queryFn: () => fetch(`/api/issues/${todo?.issueId}`).then(res => res.json()),
    enabled: !!todo?.issueId,
  });

  // Fetch research history
  const { data: queries = [], isLoading: queriesLoading, refetch } = useQuery<TodoAiResearchQueryWithAuthor[]>({
    queryKey: ["/api/todo-template-assignments", assignment.id, "ai-research"],
    refetchInterval: pollingQueryId ? 2000 : false, // Poll while waiting for response
  });

  // Fetch attachments
  const { data: attachments = [] } = useQuery<TodoFile[]>({
    queryKey: ["/api/todos", todoId, "attachments-context"],
  });

  // Determine if all context data is ready (goal/issue only if they exist)
  const contextReady = todo && !todoLoading && !queriesLoading && 
    (!todo.goalId || !goalLoading) && 
    (!todo.issueId || !issueLoading);

  // Debug logging
  console.log('[AI Research] State:', {
    todoId,
    todo: todo ? { title: todo.title, goalId: todo.goalId, issueId: todo.issueId } : null,
    todoLoading,
    queriesLoading,
    queriesLength: queries.length,
    contextReady,
    hasSuggestedPrompt,
    currentQuery: query.substring(0, 50)
  });

  // Auto-suggest prompt when todo context is loaded and no queries exist yet
  // Wait for all context to finish loading before deciding to auto-suggest
  useEffect(() => {
    console.log('[AI Research] Effect running:', { contextReady, hasSuggestedPrompt, queriesLength: queries.length, queryEmpty: query === "", hasTodo: !!todo });
    
    // Don't auto-suggest while still loading context data
    if (!contextReady) {
      console.log('[AI Research] Skipping: context not ready');
      return;
    }
    // Don't auto-suggest if we already suggested or if there's existing history
    if (hasSuggestedPrompt || queries.length > 0) {
      console.log('[AI Research] Skipping: already suggested or has history');
      return;
    }
    // Don't overwrite user input
    if (query !== "") {
      console.log('[AI Research] Skipping: query not empty');
      return;
    }
    // Need todo data to generate suggestion
    if (!todo) {
      console.log('[AI Research] Skipping: no todo');
      return;
    }
    
    const suggestedPrompt = generateSuggestedPrompt(todo, goal, issue);
    console.log('[AI Research] Generated prompt:', suggestedPrompt.substring(0, 100));
    if (suggestedPrompt) {
      setQuery(suggestedPrompt);
      setHasSuggestedPrompt(true);
    }
  }, [todo, goal, issue, queries.length, query, hasSuggestedPrompt, contextReady]);

  // Check if any query is still processing
  useEffect(() => {
    const processingQuery = queries.find(q => q.status === 'processing');
    if (processingQuery) {
      setPollingQueryId(processingQuery.id);
    } else {
      setPollingQueryId(null);
    }
  }, [queries]);

  const submitQueryMutation = useMutation({
    mutationFn: async (prompt: string) => {
      const res = await apiRequest("POST", `/api/todo-template-assignments/${assignment.id}/ai-research`, {
        prompt,
        includeAttachments,
        todoId,
      });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "ai-research"] });
      setQuery("");
      setPollingQueryId(data.id);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to submit research query",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = () => {
    if (!query.trim()) return;
    submitQueryMutation.mutate(query.trim());
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <Card className="border-blue-500/30 bg-blue-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-blue-500" />
            <CardTitle className="text-sm font-medium">AI Research Agent</CardTitle>
            {pollingQueryId && (
              <Badge variant="secondary" className="bg-blue-500/20 text-blue-600 text-xs animate-pulse">
                <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                Researching...
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onRemove}
              data-testid="button-remove-ai-research"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <CardDescription className="text-xs">
          Search the web and get AI-powered research with citations
        </CardDescription>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-4">
          {/* Query Input */}
          <div className="space-y-3">
            {hasSuggestedPrompt && queries.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
                <Sparkles className="h-3 w-3" />
                <span>Suggested prompt based on todo context - edit as needed</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() => {
                    const newPrompt = generateSuggestedPrompt(todo, goal, issue);
                    setQuery(newPrompt);
                  }}
                  data-testid="button-regenerate-suggestion"
                >
                  <RefreshCw className="h-3 w-3 mr-1" />
                  Regenerate
                </Button>
              </div>
            )}
            <div className="flex gap-2">
              <Textarea
                placeholder={todo ? "Edit the suggested prompt above, or write your own research question..." : "Loading todo context..."}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-[80px] text-sm resize-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                data-testid="textarea-research-query"
              />
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="include-attachments"
                  checked={includeAttachments}
                  onCheckedChange={(checked) => setIncludeAttachments(checked === true)}
                  data-testid="checkbox-include-attachments"
                />
                <label htmlFor="include-attachments" className="text-xs text-muted-foreground cursor-pointer flex items-center gap-1">
                  <Paperclip className="h-3 w-3" />
                  Include attachments as context
                  {attachments.length > 0 && (
                    <Badge variant="outline" className="text-[10px] ml-1">
                      {attachments.length} file{attachments.length !== 1 ? 's' : ''}
                    </Badge>
                  )}
                </label>
              </div>
              
              <Button 
                size="sm" 
                onClick={handleSubmit} 
                disabled={!query.trim() || submitQueryMutation.isPending}
                className="gap-1"
                data-testid="button-submit-research"
              >
                {submitQueryMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Research
              </Button>
            </div>
          </div>

          {/* Attachments Preview */}
          {includeAttachments && attachments.length > 0 && (
            <div className="p-2 bg-muted/50 rounded-md">
              <p className="text-xs text-muted-foreground mb-1">Attached files for context:</p>
              <div className="flex flex-wrap gap-1">
                {attachments.map((file) => (
                  <Badge key={file.id} variant="secondary" className="text-[10px]">
                    {file.originalFileName}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <Separator />

          {/* Research History */}
          <div className="space-y-3 overflow-hidden">
            <Label className="text-xs text-muted-foreground">Research History</Label>
            
            {queriesLoading ? (
              <div className="flex items-center justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : queries.length > 0 ? (
              <ScrollArea className="h-[300px] w-full">
                <div className="space-y-4 pr-4 min-w-0">
                  {queries.map((q) => (
                    <div key={q.id} className="space-y-2">
                      {/* Query */}
                      <div className="flex items-start gap-2">
                        <Avatar className="h-6 w-6 flex-shrink-0">
                          <AvatarImage src={q.requestedByUser?.profilePhotoPath || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {getInitials(q.requestedByUser?.name || 'U')}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium break-words">{q.prompt}</p>
                          <p className="text-xs text-muted-foreground">
                            {q.createdAt ? new Date(q.createdAt).toLocaleString() : ''}
                            {q.includeAttachments && (
                              <span className="ml-2 text-blue-500">
                                <Paperclip className="h-3 w-3 inline" /> with attachments
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      
                      {/* Response */}
                      <div className="ml-4 sm:ml-8 p-3 bg-background rounded-lg border overflow-hidden">
                        {q.status === 'processing' ? (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm">Researching...</span>
                          </div>
                        ) : q.status === 'error' ? (
                          <div className="flex items-center gap-2 text-destructive">
                            <AlertCircle className="h-4 w-4" />
                            <span className="text-sm break-words">{q.errorMessage || 'Research failed'}</span>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{q.responseContent}</p>
                            
                            {/* Citations */}
                            {q.citations && Array.isArray(q.citations) && q.citations.length > 0 && (
                              <div className="mt-3 pt-2 border-t">
                                <p className="text-xs text-muted-foreground mb-1">Sources:</p>
                                <div className="flex flex-wrap gap-1">
                                  {q.citations.map((citation, idx) => (
                                    <a
                                      key={idx}
                                      href={citation}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs text-blue-500 hover:underline"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      {new URL(citation).hostname}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : (
              <p className="text-xs text-muted-foreground italic text-center py-4">
                No research queries yet. Ask a question to get started!
              </p>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

interface NanoBananaTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  todoId: string;
  onRemove: () => void;
}

function NanoBananaTemplate({ assignment, todoId, onRemove }: NanoBananaTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const { toast } = useToast();

  const { data: todo } = useQuery<any>({
    queryKey: ["/api/todos", todoId],
  });

  const { data: goal } = useQuery<any>({
    queryKey: ["/api/goals", todo?.goalId],
    enabled: !!todo?.goalId,
  });

  const generateImageMutation = useMutation({
    mutationFn: async (customPrompt?: string) => {
      const res = await apiRequest("POST", `/api/todos/${todoId}/generate-image`, { customPrompt });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos"] });
      toast({
        title: "Image generated!",
        description: "Your AI image has been created successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to generate image",
        description: error?.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const [customPrompt, setCustomPrompt] = useState("");

  const handleGenerate = () => {
    generateImageMutation.mutate(customPrompt || undefined);
  };

  return (
    <Card className="border-amber-200 dark:border-amber-800">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-500/10">
              <ImagePlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <CardTitle className="text-sm font-medium">Nano Banana</CardTitle>
              <p className="text-xs text-muted-foreground">AI Image Generator</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      {isExpanded && (
        <CardContent className="space-y-4">
          {/* Current Generated Image */}
          {todo?.generatedImageUrl && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Generated Image</Label>
              <div className="relative group">
                <img 
                  src={todo.generatedImageUrl} 
                  alt="Generated" 
                  className="w-full max-w-md rounded-lg border shadow-sm"
                />
                {todo.generatedImagePrompt && (
                  <p className="mt-2 text-xs text-muted-foreground italic">
                    Prompt: {todo.generatedImagePrompt}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Custom Prompt Input */}
          <div className="space-y-2">
            <Label className="text-xs">Custom prompt (optional)</Label>
            <Textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder={`Auto-generates from: "${todo?.title || 'todo title'}"${goal?.title ? ` + Goal: "${goal.title}"` : ''}`}
              className="text-sm min-h-[80px]"
            />
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={generateImageMutation.isPending}
            className="w-full"
            data-testid="button-generate-nano-banana"
          >
            {generateImageMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : todo?.generatedImageUrl ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Regenerate Image
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Generate Image
              </>
            )}
          </Button>
        </CardContent>
      )}
    </Card>
  );
}

// Content Creation Framework Template
interface ContentCreationTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  todoId: string;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

interface SlideContent {
  title: string;
  type: string;
  content: string | string[];
}

function ContentCreationTemplate({ assignment, todoId, onUpdate, onRemove }: ContentCreationTemplateProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [outcomeGoal, setOutcomeGoal] = useState(
    (assignment.config as any)?.outcomeGoal || ""
  );
  const [slides, setSlides] = useState<SlideContent[]>(
    (assignment.config as any)?.slides || []
  );
  const [activeSlide, setActiveSlide] = useState(0);
  const { toast } = useToast();

  const { data: todo } = useQuery<any>({
    queryKey: ["/api/todos", todoId],
  });

  const generateMutation = useMutation({
    mutationFn: async (goal: string) => {
      const res = await apiRequest("POST", `/api/content-creation/generate`, { 
        outcomeGoal: goal,
        todoId 
      });
      return await res.json();
    },
    onSuccess: (data) => {
      setSlides(data.slides);
      onUpdate({ outcomeGoal, slides: data.slides });
      toast({
        title: "Presentation generated!",
        description: "Your 8-slide presentation is ready.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to generate presentation",
        description: error?.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const handleGenerate = () => {
    if (!outcomeGoal.trim()) {
      toast({
        title: "Outcome goal required",
        description: "Please enter an outcome goal to generate content",
        variant: "destructive",
      });
      return;
    }
    generateMutation.mutate(outcomeGoal);
  };

  const slideColors = [
    "bg-blue-500/10 border-blue-500/30",
    "bg-red-500/10 border-red-500/30",
    "bg-green-500/10 border-green-500/30",
    "bg-purple-500/10 border-purple-500/30",
    "bg-amber-500/10 border-amber-500/30",
    "bg-pink-500/10 border-pink-500/30",
    "bg-cyan-500/10 border-cyan-500/30",
    "bg-emerald-500/10 border-emerald-500/30",
  ];

  return (
    <Card className="border-purple-200 dark:border-purple-800">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-purple-500/10">
              <Presentation className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <CardTitle className="text-sm font-medium">Content Creation Framework</CardTitle>
              <p className="text-xs text-muted-foreground">AI-Powered Slideshow Generator</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      {isExpanded && (
        <CardContent className="space-y-4">
          {/* Outcome Goal Input */}
          <div className="space-y-2">
            <Label className="text-xs font-medium">Outcome Goal</Label>
            <Textarea
              value={outcomeGoal}
              onChange={(e) => setOutcomeGoal(e.target.value)}
              placeholder="Enter the outcome goal for your content (e.g., 'Help people save $1000 in 30 days' or 'Master public speaking in 2 weeks')"
              className="text-sm min-h-[80px]"
              data-testid="input-outcome-goal"
            />
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={generateMutation.isPending || !outcomeGoal.trim()}
            className="w-full"
            data-testid="button-generate-presentation"
          >
            {generateMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating 8-slide presentation...
              </>
            ) : slides.length > 0 ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Regenerate Presentation
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Generate Presentation
              </>
            )}
          </Button>

          {/* Slides Display */}
          {slides.length > 0 && (
            <div className="space-y-4 mt-4">
              {/* Slide Navigation */}
              <div className="flex flex-wrap gap-2">
                {slides.map((slide, index) => (
                  <Button
                    key={index}
                    variant={activeSlide === index ? "default" : "outline"}
                    size="sm"
                    onClick={() => setActiveSlide(index)}
                    className="text-xs"
                    data-testid={`button-slide-${index + 1}`}
                  >
                    {index + 1}. {slide.type}
                  </Button>
                ))}
              </div>

              {/* Active Slide Content */}
              <Card className={`${slideColors[activeSlide]} border-2`}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary" className="text-xs">
                      Slide {activeSlide + 1} of {slides.length}
                    </Badge>
                    <span className="text-xs text-muted-foreground uppercase tracking-wider">
                      {slides[activeSlide]?.type}
                    </span>
                  </div>
                  <CardTitle className="text-lg">
                    {slides[activeSlide]?.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {Array.isArray(slides[activeSlide]?.content) ? (
                    <ul className="space-y-2">
                      {(slides[activeSlide].content as string[]).map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-primary font-bold">•</span>
                          <span className="text-sm">{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">
                      {slides[activeSlide]?.content}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Slide Navigation Arrows */}
              <div className="flex justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveSlide(Math.max(0, activeSlide - 1))}
                  disabled={activeSlide === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveSlide(Math.min(slides.length - 1, activeSlide + 1))}
                  disabled={activeSlide === slides.length - 1}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

// ==========================================
// Quiz Template Component
// ==========================================

interface QuizWithQuestions extends Quiz {
  questions: QuizQuestion[];
}

interface QuizTemplateProps {
  todoId: string;
  onRemove: () => void;
}

interface QuizTemplateData {
  id: string;
  title: string;
  description: string | null;
  questions: Array<{
    questionText: string;
    questionType: 'multiple_choice' | 'true_false' | 'text';
    options?: string[];
    correctAnswer?: string;
  }>;
  passingScore: number | null;
  isStock: boolean;
}

export function QuizTemplate({ todoId, onRemove }: QuizTemplateProps) {
  const { toast } = useToast();
  const [isExpanded, setIsExpanded] = useState(true);
  const [showResponses, setShowResponses] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionType, setNewQuestionType] = useState<"multiple_choice" | "true_false" | "text">("multiple_choice");
  const [newOptions, setNewOptions] = useState<string[]>(["", ""]);
  const [newCorrectAnswer, setNewCorrectAnswer] = useState("");
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [saveTemplateDialogOpen, setSaveTemplateDialogOpen] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");

  const { data: quiz, isLoading: quizLoading } = useQuery<QuizWithQuestions | null>({
    queryKey: ["/api/todos", todoId, "quiz"],
    queryFn: async () => {
      const res = await fetch(`/api/todos/${todoId}/quiz`);
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error("Failed to fetch quiz");
      }
      return res.json();
    },
  });

  const { data: responses = [], isLoading: responsesLoading } = useQuery<QuizResponse[]>({
    queryKey: ["/api/quizzes", quiz?.id, "responses"],
    queryFn: async () => {
      if (!quiz?.id) return [];
      const res = await fetch(`/api/quizzes/${quiz.id}/responses`);
      if (!res.ok) throw new Error("Failed to fetch responses");
      return res.json();
    },
    enabled: !!quiz?.id && showResponses,
  });

  const { data: quizTemplates } = useQuery<{ stock: QuizTemplateData[]; company: QuizTemplateData[] }>({
    queryKey: ["/api/quiz-templates"],
    enabled: showTemplateDialog,
  });

  const loadTemplateMutation = useMutation({
    mutationFn: async (template: QuizTemplateData) => {
      if (!quiz?.id) throw new Error("No quiz to load into");
      for (const q of template.questions) {
        await apiRequest("POST", `/api/quizzes/${quiz.id}/questions`, {
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options || null,
          correctAnswer: q.correctAnswer || null,
        });
      }
      return template;
    },
    onSuccess: (template) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      setShowTemplateDialog(false);
      toast({ title: "Template loaded", description: `Added ${template.questions.length} questions from "${template.title}"` });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error?.message || "Failed to load template", variant: "destructive" });
    },
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!quiz || !sortedQuestions.length) throw new Error("No questions to save");
      const res = await apiRequest("POST", "/api/quiz-templates", {
        title: saveTemplateName || quiz.title || "My Quiz Template",
        description: quiz.description,
        questions: sortedQuestions.map(q => ({
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options,
          correctAnswer: q.correctAnswer,
        })),
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quiz-templates"] });
      setSaveTemplateDialogOpen(false);
      setSaveTemplateName("");
      toast({ title: "Template saved", description: "Quiz saved as a reusable template" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error?.message || "Failed to save template", variant: "destructive" });
    },
  });

  const sortedQuestions = useMemo(() => 
    [...(quiz?.questions || [])].sort((a, b) => a.orderIndex - b.orderIndex),
    [quiz?.questions]
  );

  const createQuizMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/quizzes", {
        todoId,
        title: "Quiz",
        description: "",
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      toast({ title: "Quiz created" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create quiz",
        variant: "destructive",
      });
    },
  });

  const togglePublicMutation = useMutation({
    mutationFn: async (makePublic: boolean) => {
      if (!quiz?.id) return;
      const res = await apiRequest("PATCH", `/api/quizzes/${quiz.id}/public`, { isPublic: makePublic });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      toast({
        title: data?.isPublic ? "Quiz made public" : "Quiz made private",
        description: data?.isPublic ? "Anyone with the link can now take the quiz" : "Only team members can access the quiz now",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to update public setting",
        variant: "destructive",
      });
    },
  });

  const addQuestionMutation = useMutation({
    mutationFn: async () => {
      if (!quiz?.id) return;
      const filteredOptions = newOptions.filter(o => o.trim());
      const res = await apiRequest("POST", `/api/quizzes/${quiz.id}/questions`, {
        questionText: newQuestionText,
        questionType: newQuestionType,
        options: newQuestionType === "multiple_choice" ? filteredOptions : null,
        correctAnswer: newCorrectAnswer || null,
        orderIndex: (quiz.questions?.length || 0),
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      setNewQuestionText("");
      setNewQuestionType("multiple_choice");
      setNewOptions(["", ""]);
      setNewCorrectAnswer("");
      toast({ title: "Question added" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to add question",
        variant: "destructive",
      });
    },
  });

  const updateQuestionMutation = useMutation({
    mutationFn: async ({ questionId, updates }: { questionId: string; updates: any }) => {
      const res = await apiRequest("PATCH", `/api/quiz-questions/${questionId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      setEditingQuestion(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to update question",
        variant: "destructive",
      });
    },
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: async (questionId: string) => {
      const res = await apiRequest("DELETE", `/api/quiz-questions/${questionId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "quiz"] });
      toast({ title: "Question deleted" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to delete question",
        variant: "destructive",
      });
    },
  });

  const handleCopyLink = () => {
    if (quiz?.publicToken) {
      const publicUrl = `${window.location.origin}/quiz/${quiz.publicToken}`;
      navigator.clipboard.writeText(publicUrl);
      toast({
        title: "Link copied!",
        description: "Share this link with anyone to let them take the quiz",
      });
    }
  };

  const handleAddOption = () => {
    setNewOptions([...newOptions, ""]);
  };

  const handleRemoveOption = (index: number) => {
    setNewOptions(newOptions.filter((_, i) => i !== index));
  };

  const handleOptionChange = (index: number, value: string) => {
    const updated = [...newOptions];
    updated[index] = value;
    setNewOptions(updated);
  };

  const getQuestionTypeIcon = (type: string) => {
    switch (type) {
      case "multiple_choice": return <CircleDot className="h-4 w-4" />;
      case "true_false": return <ToggleLeft className="h-4 w-4" />;
      case "text": return <FileText className="h-4 w-4" />;
      default: return <CircleDot className="h-4 w-4" />;
    }
  };

  const getQuestionTypeLabel = (type: string) => {
    switch (type) {
      case "multiple_choice": return "Multiple Choice";
      case "true_false": return "True/False";
      case "text": return "Text Answer";
      default: return type;
    }
  };

  if (quizLoading) {
    return (
      <Card className="border-purple-200 dark:border-purple-800">
        <CardContent className="py-8 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!quiz) {
    return (
      <Card className="border-purple-200 dark:border-purple-800">
        <CardContent className="py-8 text-center">
          <ClipboardList className="h-10 w-10 mx-auto mb-4 text-purple-500 opacity-50" />
          <p className="text-muted-foreground mb-4">No quiz created yet</p>
          <Button
            onClick={() => createQuizMutation.mutate()}
            disabled={createQuizMutation.isPending}
            className="bg-purple-600 hover:bg-purple-700"
            data-testid="button-create-quiz"
          >
            {createQuizMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Plus className="h-4 w-4 mr-1" />
                Create Quiz
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-purple-200 dark:border-purple-800">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <ClipboardList className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <CardTitle className="text-base">Quiz</CardTitle>
              <p className="text-xs text-muted-foreground">
                {sortedQuestions.length} questions · {responses.length} responses
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={onRemove}
                  className="text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Remove Template
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="space-y-4">
          <div className="p-3 bg-muted/50 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Make quiz public</span>
              </div>
              <Switch
                checked={quiz.isPublic || false}
                onCheckedChange={(checked) => togglePublicMutation.mutate(checked)}
                disabled={togglePublicMutation.isPending}
                data-testid="switch-public-quiz"
              />
            </div>
            
            {quiz.isPublic && quiz.publicToken && (
              <div className="flex items-center gap-2 p-2 bg-purple-100 dark:bg-purple-900/30 rounded border border-purple-200 dark:border-purple-800">
                <Globe className="h-4 w-4 text-purple-600 dark:text-purple-400 flex-shrink-0" />
                <code className="text-xs text-purple-700 dark:text-purple-300 flex-1 truncate">
                  {window.location.origin}/quiz/{quiz.publicToken}
                </code>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopyLink}
                  className="h-7 px-2 text-purple-600 dark:text-purple-400 hover:text-purple-700 hover:bg-purple-200/50 dark:hover:bg-purple-800/50"
                  data-testid="button-copy-quiz-link"
                >
                  <Copy className="h-3.5 w-3.5 mr-1" />
                  Copy
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant={showResponses ? "default" : "outline"}
              size="sm"
              onClick={() => setShowResponses(!showResponses)}
              className={showResponses ? "bg-purple-600 hover:bg-purple-700" : ""}
              data-testid="button-toggle-responses"
            >
              <Eye className="h-4 w-4 mr-1" />
              {showResponses ? "Hide Responses" : "View Responses"}
              {responses.length > 0 && (
                <Badge variant="secondary" className="ml-2">{responses.length}</Badge>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowTemplateDialog(true)}
              data-testid="button-load-template"
            >
              <Library className="h-4 w-4 mr-1" />
              Load Template
            </Button>
            {sortedQuestions.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSaveTemplateDialogOpen(true)}
                data-testid="button-save-template"
              >
                <Save className="h-4 w-4 mr-1" />
                Save as Template
              </Button>
            )}
          </div>

          {showResponses && (
            <div className="space-y-2 border rounded-lg p-3">
              <h4 className="font-medium text-sm">Quiz Responses</h4>
              {responsesLoading ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : responses.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">No responses yet</p>
              ) : (
                <div className="space-y-2">
                  {responses.map((response) => (
                    <div
                      key={response.id}
                      className="flex items-center justify-between p-2 bg-muted/50 rounded"
                    >
                      <span className="text-sm font-medium">
                        {response.respondentName || "Anonymous"}
                      </span>
                      <Badge variant={response.score === response.totalQuestions ? "default" : "secondary"}>
                        {response.score}/{response.totalQuestions} correct
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <Separator />

          <div className="space-y-3">
            <h4 className="font-medium text-sm">Questions</h4>
            
            {sortedQuestions.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <ClipboardList className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No questions yet. Add your first question below.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {sortedQuestions.map((question, idx) => (
                  <div
                    key={question.id}
                    className="p-3 border rounded-lg bg-background"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1">
                        <span className="text-sm font-medium text-muted-foreground mt-0.5">
                          {idx + 1}.
                        </span>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{question.questionText}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-xs">
                              {getQuestionTypeIcon(question.questionType)}
                              <span className="ml-1">{getQuestionTypeLabel(question.questionType)}</span>
                            </Badge>
                            {question.correctAnswer && (
                              <span className="text-xs text-green-600 dark:text-green-400">
                                Answer: {question.correctAnswer}
                              </span>
                            )}
                          </div>
                          {question.questionType === "multiple_choice" && question.options && (
                            <div className="mt-2 space-y-1">
                              {question.options.map((opt, optIdx) => (
                                <div
                                  key={optIdx}
                                  className={`text-xs px-2 py-1 rounded ${
                                    opt === question.correctAnswer
                                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                                      : 'bg-muted'
                                  }`}
                                >
                                  {opt}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteQuestionMutation.mutate(question.id)}
                        disabled={deleteQuestionMutation.isPending}
                        className="text-muted-foreground hover:text-destructive"
                        data-testid={`button-delete-question-${question.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator />

          <div className="space-y-3">
            <h4 className="font-medium text-sm">Add New Question</h4>
            
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Question Type</Label>
                <Select
                  value={newQuestionType}
                  onValueChange={(v) => setNewQuestionType(v as any)}
                >
                  <SelectTrigger className="mt-1" data-testid="select-question-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
                    <SelectItem value="true_false">True/False</SelectItem>
                    <SelectItem value="text">Text Answer</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs">Question Text</Label>
                <Input
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="Enter your question..."
                  className="mt-1"
                  data-testid="input-question-text"
                />
              </div>

              {newQuestionType === "multiple_choice" && (
                <div className="space-y-2">
                  <Label className="text-xs">Options</Label>
                  {newOptions.map((opt, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={opt}
                        onChange={(e) => handleOptionChange(idx, e.target.value)}
                        placeholder={`Option ${idx + 1}`}
                        className="flex-1"
                        data-testid={`input-option-${idx}`}
                      />
                      {newOptions.length > 2 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveOption(idx)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleAddOption}
                    className="w-full"
                    data-testid="button-add-option"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Option
                  </Button>
                </div>
              )}

              <div>
                <Label className="text-xs">Correct Answer</Label>
                {newQuestionType === "multiple_choice" ? (
                  <Select
                    value={newCorrectAnswer}
                    onValueChange={setNewCorrectAnswer}
                  >
                    <SelectTrigger className="mt-1" data-testid="select-correct-answer">
                      <SelectValue placeholder="Select correct answer" />
                    </SelectTrigger>
                    <SelectContent>
                      {newOptions.filter(o => o.trim()).map((opt, idx) => (
                        <SelectItem key={idx} value={opt}>{opt}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : newQuestionType === "true_false" ? (
                  <Select
                    value={newCorrectAnswer}
                    onValueChange={setNewCorrectAnswer}
                  >
                    <SelectTrigger className="mt-1" data-testid="select-correct-answer-tf">
                      <SelectValue placeholder="Select correct answer" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="True">True</SelectItem>
                      <SelectItem value="False">False</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={newCorrectAnswer}
                    onChange={(e) => setNewCorrectAnswer(e.target.value)}
                    placeholder="Enter correct answer (optional for text questions)"
                    className="mt-1"
                    data-testid="input-correct-answer"
                  />
                )}
              </div>

              <Button
                onClick={() => addQuestionMutation.mutate()}
                disabled={!newQuestionText.trim() || addQuestionMutation.isPending}
                className="w-full bg-purple-600 hover:bg-purple-700"
                data-testid="button-add-question"
              >
                {addQuestionMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-1" />
                    Add Question
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      )}

      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-lg max-h-[70vh]">
          <DialogHeader>
            <DialogTitle>Load Quiz Template</DialogTitle>
            <DialogDescription>Choose a template to load questions from</DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[400px] pr-4">
            {quizTemplates?.stock && quizTemplates.stock.length > 0 && (
              <div className="mb-4">
                <h4 className="font-medium text-sm mb-2 text-purple-600">Stock Templates</h4>
                <div className="space-y-2">
                  {quizTemplates.stock.map((template) => (
                    <div key={template.id} className="p-3 border rounded-lg hover:border-purple-500 cursor-pointer" onClick={() => loadTemplateMutation.mutate(template)}>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-sm">{template.title}</p>
                          <p className="text-xs text-muted-foreground">{template.questions.length} questions</p>
                        </div>
                        <Badge variant="secondary" className="bg-purple-100 text-purple-700">Stock</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {quizTemplates?.company && quizTemplates.company.length > 0 && (
              <div>
                <h4 className="font-medium text-sm mb-2">Your Templates</h4>
                <div className="space-y-2">
                  {quizTemplates.company.map((template) => (
                    <div key={template.id} className="p-3 border rounded-lg hover:border-purple-500 cursor-pointer" onClick={() => loadTemplateMutation.mutate(template)}>
                      <p className="font-medium text-sm">{template.title}</p>
                      <p className="text-xs text-muted-foreground">{template.questions.length} questions</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(!quizTemplates?.stock?.length && !quizTemplates?.company?.length) && (
              <p className="text-center text-muted-foreground py-8">No templates available</p>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <AlertDialog open={saveTemplateDialogOpen} onOpenChange={setSaveTemplateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save Quiz as Template</AlertDialogTitle>
            <AlertDialogDescription>Save this quiz as a reusable template for future use.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label>Template Name</Label>
            <Input value={saveTemplateName} onChange={(e) => setSaveTemplateName(e.target.value)} placeholder="My Quiz Template" className="mt-2" data-testid="input-template-name" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => saveTemplateMutation.mutate()} disabled={saveTemplateMutation.isPending} data-testid="button-confirm-save-template">
              {saveTemplateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Template"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

// ==========================================
// Voting Template Component
// ==========================================

interface VotingTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  todoId: string;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function VotingTemplate({ assignment, todoId, onUpdate, onRemove }: VotingTemplateProps) {
  const { toast } = useToast();
  const [isExpanded, setIsExpanded] = useState(true);
  const [newOptionText, setNewOptionText] = useState("");

  const config = (assignment.config as { allowNewOptions?: boolean; multipleVotes?: boolean } | null) || {};
  const allowNewOptions = config.allowNewOptions !== false;
  
  // Public voting state - read from assignment
  const isPublic = (assignment as any).isPublic || false;
  const publicToken = (assignment as any).publicToken || null;

  const { data: options = [], isLoading } = useQuery<TodoVotingOptionWithDetails[]>({
    queryKey: ["/api/todo-template-assignments", assignment.id, "voting-options"],
    refetchInterval: 3000,
  });
  
  // Toggle public voting mutation
  const togglePublicMutation = useMutation({
    mutationFn: async (makePublic: boolean) => {
      const res = await apiRequest("PATCH", `/api/todo-template-assignments/${assignment.id}/public`, { isPublic: makePublic });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "templates"] });
      toast({
        title: data.isPublic ? "Vote made public" : "Vote made private",
        description: data.isPublic ? "Anyone with the link can now vote" : "Only team members can vote now",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to update public setting",
        variant: "destructive",
      });
    },
  });
  
  const handleCopyLink = () => {
    if (publicToken) {
      const publicUrl = `${window.location.origin}/vote/${publicToken}`;
      navigator.clipboard.writeText(publicUrl);
      toast({
        title: "Link copied!",
        description: "Share this link with anyone to let them vote",
      });
    }
  };

  const createOptionMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await apiRequest("POST", `/api/todo-template-assignments/${assignment.id}/voting-options`, { content });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "voting-options"] });
      setNewOptionText("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to add option",
        variant: "destructive",
      });
    },
  });

  const deleteOptionMutation = useMutation({
    mutationFn: async (optionId: string) => {
      const res = await apiRequest("DELETE", `/api/voting-options/${optionId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "voting-options"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to delete option",
        variant: "destructive",
      });
    },
  });

  const voteMutation = useMutation({
    mutationFn: async ({ optionId, hasVoted }: { optionId: string; hasVoted: boolean }) => {
      if (hasVoted) {
        const res = await apiRequest("DELETE", `/api/voting-options/${optionId}/vote`);
        return await res.json();
      } else {
        const res = await apiRequest("POST", `/api/voting-options/${optionId}/vote`);
        return await res.json();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todo-template-assignments", assignment.id, "voting-options"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to vote",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newOptionText.trim()) {
      createOptionMutation.mutate(newOptionText.trim());
    }
  };

  const totalVotes = options.reduce((sum, opt) => sum + opt.voteCount, 0);

  return (
    <Card className="border-green-200 dark:border-green-800">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
              <Vote className="h-4 w-4 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <CardTitle className="text-base">{assignment.template.name}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {options.length} options · {totalVotes} votes
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem 
                  onClick={onRemove}
                  className="text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Remove Template
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="space-y-4">
          {/* Settings */}
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Allow anyone to add options</span>
              </div>
              <Switch
                checked={allowNewOptions}
                onCheckedChange={(checked) => {
                  onUpdate({ ...config, allowNewOptions: checked });
                }}
                data-testid="switch-allow-new-options"
              />
            </div>
            
            {/* Public Voting Toggle */}
            <div className="p-3 bg-muted/50 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Link className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">Make vote public</span>
                </div>
                <Switch
                  checked={isPublic}
                  onCheckedChange={(checked) => {
                    togglePublicMutation.mutate(checked);
                  }}
                  disabled={togglePublicMutation.isPending}
                  data-testid="switch-public-voting"
                />
              </div>
              
              {/* Show public URL when enabled */}
              {isPublic && publicToken && (
                <div className="flex items-center gap-2 p-2 bg-green-100 dark:bg-green-900/30 rounded border border-green-200 dark:border-green-800">
                  <Globe className="h-4 w-4 text-green-600 dark:text-green-400 flex-shrink-0" />
                  <code className="text-xs text-green-700 dark:text-green-300 flex-1 truncate">
                    {window.location.origin}/vote/{publicToken}
                  </code>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleCopyLink}
                    className="h-7 px-2 text-green-600 dark:text-green-400 hover:text-green-700 hover:bg-green-200/50 dark:hover:bg-green-800/50"
                    data-testid="button-copy-public-link"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1" />
                    Copy
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Options List */}
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : options.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Vote className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No options yet. Add the first one!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {options.map((option) => {
                const percentage = totalVotes > 0 ? Math.round((option.voteCount / totalVotes) * 100) : 0;
                
                return (
                  <div
                    key={option.id}
                    className={`relative p-3 rounded-lg border transition-all ${
                      option.hasVoted 
                        ? 'border-green-500 bg-green-50 dark:bg-green-900/20' 
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    {/* Progress bar background */}
                    <div 
                      className="absolute inset-0 bg-green-100 dark:bg-green-900/30 rounded-lg transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                    
                    <div className="relative flex items-center justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{option.content}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-muted-foreground">
                            by {option.author.name}
                          </span>
                          {option.voters.length > 0 && (
                            <div className="flex -space-x-1">
                              {option.voters.slice(0, 3).map((voter) => (
                                <Avatar key={voter.id} className="h-5 w-5 border-2 border-background">
                                  <AvatarImage src={voter.profilePhotoPath || undefined} />
                                  <AvatarFallback className="text-[8px]">
                                    {voter.name?.charAt(0) || '?'}
                                  </AvatarFallback>
                                </Avatar>
                              ))}
                              {option.voters.length > 3 && (
                                <span className="text-xs text-muted-foreground ml-1">
                                  +{option.voters.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold min-w-[3rem] text-right">
                          {option.voteCount} ({percentage}%)
                        </span>
                        <Button
                          size="sm"
                          variant={option.hasVoted ? "default" : "outline"}
                          onClick={() => voteMutation.mutate({ optionId: option.id, hasVoted: option.hasVoted })}
                          disabled={voteMutation.isPending}
                          className="min-w-[80px]"
                          data-testid={`button-vote-${option.id}`}
                        >
                          {voteMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : option.hasVoted ? (
                            <>
                              <Check className="h-4 w-4 mr-1" />
                              Voted
                            </>
                          ) : (
                            "Vote"
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteOptionMutation.mutate(option.id)}
                          disabled={deleteOptionMutation.isPending}
                          className="text-muted-foreground hover:text-destructive"
                          data-testid={`button-delete-option-${option.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add New Option Form */}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              value={newOptionText}
              onChange={(e) => setNewOptionText(e.target.value)}
              placeholder="Add a new voting option..."
              className="flex-1"
              data-testid="input-new-voting-option"
            />
            <Button 
              type="submit" 
              size="sm"
              disabled={!newOptionText.trim() || createOptionMutation.isPending}
              data-testid="button-add-voting-option"
            >
              {createOptionMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Plus className="h-4 w-4 mr-1" />
                  Add
                </>
              )}
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  );
}

interface AppliedTemplatesPanelProps {
  todoId: string;
  teamId?: string;
  assignments: TodoTemplateAssignmentWithTemplate[];
}

export function AppliedTemplatesPanel({ todoId, teamId, assignments }: AppliedTemplatesPanelProps) {
  const { toast } = useToast();

  const updateConfigMutation = useMutation({
    mutationFn: async ({ assignmentId, config }: { assignmentId: string; config: any }) => {
      const res = await apiRequest("PATCH", `/api/todo-template-assignments/${assignmentId}`, { config });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "templates"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to update template",
        variant: "destructive",
      });
    },
  });

  const removeTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const res = await apiRequest("DELETE", `/api/todos/${todoId}/templates/${templateId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId, "templates"] });
      toast({
        title: "Template removed",
        description: "The template has been removed from this todo.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to remove template",
        variant: "destructive",
      });
    },
  });

  if (assignments.length === 0) return null;

  return (
    <div className="space-y-4">
      {assignments.map((assignment) => {
        const handleUpdate = (config: any) => {
          updateConfigMutation.mutate({ assignmentId: assignment.id, config });
        };
        
        const handleRemove = () => {
          removeTemplateMutation.mutate(assignment.templateId);
        };

        switch (assignment.template.slug) {
          case 'ice-framework':
            return (
              <IceFrameworkTemplate
                key={assignment.id}
                assignment={assignment}
                todoId={todoId}
                teamId={teamId}
                onRemove={handleRemove}
              />
            );
          case 'meeting-notes':
            return (
              <MeetingNotesTemplate
                key={assignment.id}
                assignment={assignment}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'metric-tracker':
            return (
              <MetricTrackerTemplate
                key={assignment.id}
                assignment={assignment}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'ai-assistant':
            return (
              <AIAssistantTemplate
                key={assignment.id}
                assignment={assignment}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'ai-research-agent':
            return (
              <AiResearchAgentTemplate
                key={assignment.id}
                assignment={assignment}
                todoId={todoId}
                onRemove={handleRemove}
              />
            );
          case 'checklist':
            return (
              <ChecklistTemplate
                key={assignment.id}
                assignment={assignment}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'nano-banana':
            return (
              <NanoBananaTemplate
                key={assignment.id}
                assignment={assignment}
                todoId={todoId}
                onRemove={handleRemove}
              />
            );
          case 'content-creation-framework':
            return (
              <ContentCreationTemplate
                key={assignment.id}
                assignment={assignment}
                todoId={todoId}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'voting':
            return (
              <VotingTemplate
                key={assignment.id}
                assignment={assignment}
                todoId={todoId}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            );
          case 'quiz':
            return (
              <QuizTemplate
                key={assignment.id}
                todoId={todoId}
                onRemove={handleRemove}
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
