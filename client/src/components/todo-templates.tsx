import { useState } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  CheckSquare, Users, TrendingUp, Sparkles, Plus, X, Trash2, 
  Library, Loader2, GripVertical, Edit2, Save, ChevronDown, ChevronUp
} from "lucide-react";
import type { TodoTemplate, TodoTemplateAssignmentWithTemplate } from "@shared/schema";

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

interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

interface ChecklistTemplateProps {
  assignment: TodoTemplateAssignmentWithTemplate;
  onUpdate: (config: any) => void;
  onRemove: () => void;
}

export function ChecklistTemplate({ assignment, onUpdate, onRemove }: ChecklistTemplateProps) {
  const [newItemText, setNewItemText] = useState("");
  const [isExpanded, setIsExpanded] = useState(true);
  
  const config = assignment.config as { items?: ChecklistItem[] } || { items: [] };
  const items = config.items || [];
  
  const completedCount = items.filter(i => i.completed).length;
  const progress = items.length > 0 ? (completedCount / items.length) * 100 : 0;

  const addItem = () => {
    if (!newItemText.trim()) return;
    const newItem: ChecklistItem = {
      id: crypto.randomUUID(),
      text: newItemText.trim(),
      completed: false,
    };
    onUpdate({ items: [...items, newItem] });
    setNewItemText("");
  };

  const toggleItem = (id: string) => {
    const updatedItems = items.map(item =>
      item.id === id ? { ...item, completed: !item.completed } : item
    );
    onUpdate({ items: updatedItems });
  };

  const removeItem = (id: string) => {
    onUpdate({ items: items.filter(item => item.id !== id) });
  };

  return (
    <Card className="border-blue-500/30 bg-blue-500/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-blue-500" />
            <CardTitle className="text-sm font-medium">Subtasks Checklist</CardTitle>
            <Badge variant="secondary" className="text-xs">
              {completedCount}/{items.length}
            </Badge>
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
          <Progress value={progress} className="h-1 mt-2" />
        )}
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="space-y-3">
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-2 group">
                <Checkbox
                  checked={item.completed}
                  onCheckedChange={() => toggleItem(item.id)}
                  data-testid={`checkbox-item-${item.id}`}
                />
                <span className={`flex-1 text-sm ${item.completed ? 'line-through text-muted-foreground' : ''}`}>
                  {item.text}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => removeItem(item.id)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
          
          <div className="flex gap-2">
            <Input
              placeholder="Add a subtask..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addItem()}
              className="h-8 text-sm"
              data-testid="input-new-checklist-item"
            />
            <Button size="sm" onClick={addItem} className="h-8" data-testid="button-add-checklist-item">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      )}
    </Card>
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

interface AppliedTemplatesPanelProps {
  todoId: string;
  assignments: TodoTemplateAssignmentWithTemplate[];
}

export function AppliedTemplatesPanel({ todoId, assignments }: AppliedTemplatesPanelProps) {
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
          case 'checklist':
            return (
              <ChecklistTemplate
                key={assignment.id}
                assignment={assignment}
                onUpdate={handleUpdate}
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
          default:
            return null;
        }
      })}
    </div>
  );
}
