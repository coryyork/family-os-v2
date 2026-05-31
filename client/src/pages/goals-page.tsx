import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { usePresence, type EntityViewer } from "@/hooks/use-presence";
import { EntityViewers } from "@/components/entity-viewers";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableUserSelect } from "@/components/ui/searchable-user-select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Goal, User, Team, GoalMilestone, GoalTemplate } from "../../../shared/schema";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

// Extended goal interface to include milestones and parent goal info
interface GoalWithMilestones extends Goal {
  milestones?: GoalMilestone[];
  teams?: { id: string; name: string }[];
  parentGoal?: {
    id: string;
    title: string;
    timeframe?: string;
  } | null;
}
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Target, Search, Plus, Calendar, User as UserIcon, Users, CheckCircle2, Circle, Trash2, Eye, ChevronDown, ChevronRight, Building2, TrendingUp, Filter, Sparkles, RefreshCw, List, CalendarDays, FileText, Edit, X, Settings, Copy, Flag, CalendarClock, Flame, Rocket } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { format, differenceInDays, endOfQuarter, startOfQuarter, getQuarter } from "date-fns";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import GoalsCalendarView from "@/components/goals/goals-calendar-view";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const statusOptions = [
  { value: "on_track", label: "On Track", color: "bg-cyan-500", textColor: "text-cyan-700" },
  { value: "off_track", label: "Off Track", color: "bg-amber-500", textColor: "text-amber-700" },
  { value: "completed", label: "Completed", color: "bg-emerald-500", textColor: "text-emerald-700" },
  { value: "failed", label: "Failed", color: "bg-rose-500", textColor: "text-rose-700" },
  { value: "cancelled", label: "Cancelled", color: "bg-slate-500", textColor: "text-slate-700" }
];

// Terminal states that allow archiving
const terminalStatuses = ["completed", "failed", "cancelled"];

const priorityOptions = [
  { value: "personal", label: "Personal", color: "bg-cyan-500", textColor: "text-cyan-700" },
  { value: "team", label: "Team", color: "bg-blue-500", textColor: "text-blue-700" },
  { value: "company", label: "Company", color: "bg-indigo-500", textColor: "text-indigo-700" }
];

// Inline Date Picker wrapper with proper state management
function InlineDatePicker({ 
  goalId, 
  dueDate, 
  onDateChange 
}: { 
  goalId: number; 
  dueDate: string | null; 
  onDateChange: (date: Date | undefined) => void 
}) {
  const [month, setMonth] = useState(dueDate ? new Date(dueDate) : new Date());
  
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button 
          className={`text-sm hover:underline ${
            dueDate && new Date(dueDate) < new Date() 
              ? 'text-orange-500 font-medium' 
              : 'text-muted-foreground'
          }`}
          data-testid={`due-date-${goalId}`}
        >
          {dueDate ? format(new Date(dueDate), 'MMM d') : '-'}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <CalendarComponent
          mode="single"
          month={month}
          onMonthChange={setMonth}
          selected={dueDate ? new Date(dueDate) : undefined}
          onSelect={onDateChange}
          className="w-[280px] rounded-md border"
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

// SortableGoalRow wrapper component for drag-and-drop
interface SortableGoalRowProps {
  id: string;
  children: React.ReactNode;
  isDragDisabled?: boolean;
}

function SortableGoalRow({ id, children, isDragDisabled }: SortableGoalRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: isDragDisabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={{ ...style, touchAction: 'pan-x pan-y' }} className="relative group/row flex items-center">
      {!isDragDisabled && (
        <div
          {...attributes}
          {...listeners}
          className="flex-shrink-0 w-6 flex items-center justify-center cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground transition-colors"
          data-testid={`drag-handle-${id}`}
        >
          <GripVertical className="h-4 w-4" />
        </div>
      )}
      <div className="flex-1">
        {children}
      </div>
    </div>
  );
}

// GoalCard Component for reusable goal rendering
interface GoalCardProps {
  goal: GoalWithMilestones;
  statusOption: { value: string; label: string; color: string; textColor: string };
  priorityOption: { value: string; label: string; color: string; textColor: string };
  showArchived: boolean;
  selectedTeamId: string;
  teamMembers: User[] | undefined;
  getAssigneeName: (assigneeId: string) => string;
  getAssigneePhotoUrl: (assigneeId: string) => string | undefined;
  setLocation: (path: string) => void;
  handleDeleteClick: (goal: GoalWithMilestones) => void;
  updateGoalStatusMutation: any;
  updateGoalAssigneeMutation: any;
  updateGoalTargetDateMutation: any;
  updateGoalPriorityMutation: any;
  toggleMilestoneMutation: any;
  statusOptions: typeof statusOptions;
  priorityOptions: typeof priorityOptions;
  viewers?: EntityViewer[];
}

function GoalCard({
  goal,
  statusOption,
  priorityOption,
  showArchived,
  selectedTeamId,
  teamMembers,
  getAssigneeName,
  getAssigneePhotoUrl,
  setLocation,
  handleDeleteClick,
  updateGoalStatusMutation,
  updateGoalAssigneeMutation,
  updateGoalTargetDateMutation,
  updateGoalPriorityMutation,
  toggleMilestoneMutation,
  statusOptions,
  priorityOptions,
  viewers = [],
}: GoalCardProps) {
  return (
    <Card className={`hover:shadow-lg transition-all duration-200 border-l-4 ${
      goal.status === 'off_track' 
        ? 'border-l-red-500' 
        : goal.status === 'completed'
        ? 'border-l-green-500/50 hover:border-l-green-500'
        : goal.status === 'failed'
        ? 'border-l-red-500/50 hover:border-l-red-500'
        : 'border-l-cyan-500/30 hover:border-l-cyan-500'
    }`} data-testid={`card-goal-${goal.id}`}>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 
                    className="font-semibold text-xl text-foreground cursor-pointer hover:text-cyan-500 transition-colors" 
                    onClick={() => setLocation(`/goals/${goal.id}`)}
                    data-testid={`text-goal-title-${goal.id}`}
                  >
                    {goal.title}
                  </h3>
                  <EntityViewers viewers={viewers} max={3} />
                  {goal.parentGoal && (
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 rounded-full border border-blue-200 dark:border-blue-800">
                      <Flag className="h-3 w-3 text-blue-500" />
                      <span className="text-xs text-blue-600 dark:text-blue-400 truncate max-w-[120px]" title={goal.parentGoal.title}>
                        {goal.parentGoal.title}
                      </span>
                    </div>
                  )}
                  {selectedTeamId === "ALL" && (goal as any).teams && (goal as any).teams.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {(goal as any).teams.map((team: any, index: number) => (
                        <Badge 
                          key={team.id}
                          variant="outline" 
                          className="text-xs px-2 py-0.5 font-medium border-primary/30 text-primary bg-primary/5"
                          data-testid={`badge-goal-team-${goal.id}-${index}`}
                        >
                          {team.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <Badge 
                className={`${statusOption.color} ${statusOption.textColor} text-xs px-3 py-1.5 font-medium border border-opacity-20 rounded-full`}
                data-testid={`badge-goal-status-${goal.id}`}
              >
                {statusOption.label}
              </Badge>
            </div>
            {goal.description && (
              <p className="text-muted-foreground text-base leading-relaxed mb-4" data-testid={`text-goal-description-${goal.id}`}>
                {goal.description}
              </p>
            )}
          </div>
          
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation(`/goals/${goal.id}`)}
              className="h-8 w-8 p-0 text-muted-foreground hover:text-cyan-500"
              data-testid={`button-view-goal-${goal.id}`}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {!showArchived && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteClick(goal)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                data-testid={`button-delete-goal-${goal.id}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex flex-wrap items-center gap-4 text-sm py-4">
          {/* Status */}
          <div className="flex items-center space-x-2">
            <span className="text-xs text-muted-foreground">Status:</span>
            {!showArchived ? (
              <Select 
                value={goal.status || "on_track"}
                onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
              >
                <SelectTrigger className="h-auto w-auto p-0 border-none bg-transparent">
                  <Badge 
                    className={`${statusOption.color} ${statusOption.textColor} text-xs cursor-pointer hover:opacity-80 transition-opacity font-medium`}
                    data-testid={`select-goal-status-${goal.id}`}
                  >
                    {statusOption.value === 'off_track' && '⚠️ '}
                    {statusOption.label}
                  </Badge>
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Badge className={`${statusOption.color} ${statusOption.textColor} text-xs font-medium`}>
                {statusOption.label}
              </Badge>
            )}
          </div>
          
          {/* Priority */}
          <div className="flex items-center space-x-2">
            <span className="text-xs text-muted-foreground">Level:</span>
            {!showArchived ? (
              <Select 
                value={(goal as any).priority || "personal"}
                onValueChange={(value) => updateGoalPriorityMutation.mutate({ goalId: goal.id, priority: value })}
              >
                <SelectTrigger className="h-auto w-auto p-0 border-none bg-transparent">
                  <Badge 
                    className={`${priorityOption.color} ${priorityOption.textColor} text-xs cursor-pointer hover:opacity-80 transition-opacity font-medium`}
                    data-testid={`select-goal-priority-${goal.id}`}
                  >
                    {priorityOption.label}
                  </Badge>
                </SelectTrigger>
                <SelectContent>
                  {priorityOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Badge className={`${priorityOption.color} ${priorityOption.textColor} text-xs font-medium`}>
                {priorityOption.label}
              </Badge>
            )}
          </div>

          {/* Assignee */}
          <div className="flex items-center space-x-2">
            <span className="text-xs text-muted-foreground">Owner:</span>
            {goal.assigneeId ? (
              <>
                <Avatar className="h-7 w-7">
                  {getAssigneePhotoUrl(goal.assigneeId || '') && (
                    <AvatarImage 
                      src={getAssigneePhotoUrl(goal.assigneeId || '')} 
                      alt={getAssigneeName(goal.assigneeId || '')} 
                      data-testid={`img-avatar-${goal.assigneeId}`}
                    />
                  )}
                  <AvatarFallback className="text-xs">
                    {getAssigneeName(goal.assigneeId)?.substring(0, 2).toUpperCase() || 'UN'}
                  </AvatarFallback>
                </Avatar>
                {!showArchived ? (
                  <div className="min-w-[140px]">
                    <SearchableUserSelect
                      users={teamMembers ?? []}
                      value={goal.assigneeId}
                      onChange={(id) => updateGoalAssigneeMutation.mutate({
                        goalId: goal.id,
                        assigneeId: id,
                      })}
                      triggerClassName="h-7 text-sm border-none shadow-none bg-transparent px-1"
                      data-testid={`select-goal-owner-${goal.id}`}
                    />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {getAssigneeName(goal.assigneeId)}
                  </span>
                )}
              </>
            ) : (
              <>
                <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center" data-testid="img-avatar-unassigned">
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                </div>
                {!showArchived ? (
                  <div className="min-w-[140px]">
                    <SearchableUserSelect
                      users={teamMembers ?? []}
                      value={null}
                      onChange={(id) => updateGoalAssigneeMutation.mutate({
                        goalId: goal.id,
                        assigneeId: id,
                      })}
                      triggerClassName="h-7 text-sm border-none shadow-none bg-transparent px-1"
                      data-testid={`select-goal-owner-${goal.id}`}
                    />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Unassigned</span>
                )}
              </>
            )}
          </div>

          {/* Target Date */}
          <div className="flex items-center space-x-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            {!showArchived ? (
              <input
                type="date"
                value={goal.dueDate ? format(new Date(goal.dueDate), 'yyyy-MM-dd') : ""}
                onChange={(e) => updateGoalTargetDateMutation.mutate({ 
                  goalId: goal.id, 
                  dueDate: e.target.value || null 
                })}
                className="text-sm border rounded px-2 py-1 bg-background hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/50"
                data-testid={`input-goal-target-date-${goal.id}`}
              />
            ) : (
              <span className="text-sm text-muted-foreground">
                {goal.dueDate ? format(new Date(goal.dueDate), 'MMM dd, yyyy') : 'No target date'}
              </span>
            )}
          </div>

          {/* Milestone Progress */}
          {goal.milestones && goal.milestones.length > 0 && (
            <div className="flex items-center space-x-2">
              <Target className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                {goal.milestones.filter(m => m.completed).length}/{goal.milestones.length} milestones
              </span>
              <div className="w-12 h-2 bg-muted rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-300"
                  style={{ 
                    width: `${(goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100}%`
                  }}
                />
              </div>
            </div>
          )}
        </div>
        
        {/* Milestone Timeline */}
        {goal.milestones && goal.milestones.length > 0 && (
          <div className="border-t pt-4 mt-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-purple-500" />
                <span className="text-sm font-medium text-purple-700 dark:text-purple-300">
                  {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                </span>
                <span className="text-xs text-muted-foreground">
                  ({Math.round((goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100)}% progress)
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
              </span>
            </div>

            <div className="relative overflow-x-auto">
              {(() => {
                const sortedMilestones = goal.milestones.slice().sort((a, b) => {
                  if (!a.dueDate && !b.dueDate) return 0;
                  if (!a.dueDate) return 1;
                  if (!b.dueDate) return -1;
                  return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                });

                return (
                  <div className="flex items-center gap-3 min-w-max pb-2" style={{ minWidth: `${Math.max(300, sortedMilestones.length * 120)}px` }}>
                    {sortedMilestones.map((milestone, index) => (
                      <div key={milestone.id} className="flex items-center">
                        <div className="flex flex-col items-center relative">
                          <button
                            onClick={() => toggleMilestoneMutation.mutate({ 
                              milestoneId: milestone.id, 
                              completed: !milestone.completed 
                            })}
                            className="group relative z-10 transition-transform hover:scale-105"
                            data-testid={`button-toggle-milestone-${milestone.id}`}
                          >
                            <div className={`
                              w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-300
                              ${milestone.completed 
                                ? 'bg-green-500 border-green-500 text-white shadow-md' 
                                : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400 group-hover:border-green-400 group-hover:text-green-400'
                              }
                            `}>
                              {milestone.completed ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : (
                                <Circle className="h-3 w-3" />
                              )}
                            </div>
                          </button>

                          <div className="mt-2 text-center max-w-[100px]">
                            <div className={`text-xs font-medium truncate ${
                              milestone.completed 
                                ? 'text-green-700 dark:text-green-300' 
                                : 'text-gray-900 dark:text-gray-100'
                            }`} title={milestone.title}>
                              {milestone.title}
                            </div>
                            {milestone.dueDate && (
                              <div className="text-xs text-muted-foreground mt-0.5">
                                {format(new Date(milestone.dueDate), 'MMM d')}
                              </div>
                            )}
                          </div>
                        </div>

                        {index < sortedMilestones.length - 1 && (
                          <div className="w-16 h-0.5 mx-2 relative">
                            <div className="absolute inset-0 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
                            <div 
                              className={`absolute inset-0 rounded-full transition-all duration-500 ${
                                milestone.completed 
                                  ? 'bg-gradient-to-r from-green-400 to-purple-400' 
                                  : 'bg-gray-200 dark:bg-gray-700'
                              }`}
                              style={{ 
                                width: milestone.completed ? '100%' : '0%'
                              }}
                            ></div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function GoalsPage({ embedded = false, teamId: propTeamId }: { embedded?: boolean; teamId?: string } = {}) {
  const { user } = useAuth();
  const { selectedTeamId: ctxTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const selectedTeamId = propTeamId || ctxTeamId;
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  
  
  // Quick goal creation states
  const [quickGoalTitle, setQuickGoalTitle] = useState<string>("");
  const [quickGoalAssignee, setQuickGoalAssignee] = useState<string>("unassigned");
  const [quickGoalPriority, setQuickGoalPriority] = useState<string>("personal");
  const [quickGoalCompanyPriority, setQuickGoalCompanyPriority] = useState<number | null>(null);
  const [quickGoalTargetDate, setQuickGoalTargetDate] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [quickGoalExpanded, setQuickGoalExpanded] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<string>("priority");
  const [groupByOwner, setGroupByOwner] = useState<boolean>(true);
  const [showNewItemDialog, setShowNewItemDialog] = useState<boolean>(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [goalToDelete, setGoalToDelete] = useState<GoalWithMilestones | null>(null);
  const [collapsedOwners, setCollapsedOwners] = useState<Record<string, boolean>>({});
  const [addingGoalForOwner, setAddingGoalForOwner] = useState<string | null>(null);
  const [inlineGoalTitles, setInlineGoalTitles] = useState<Record<string, string>>({});
  const [expandedGoals, setExpandedGoals] = useState<Record<string, boolean>>({});
  const [collapsedCompanySection, setCollapsedCompanySection] = useState<boolean>(true);
  const [filtersExpanded, setFiltersExpanded] = useState<boolean>(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState<string>("");
  const GOALS_PER_PAGE = 30;
  const [displayLimit, setDisplayLimit] = useState(GOALS_PER_PAGE);
  const [aiSummaryExpanded, setAiSummaryExpanded] = useState<boolean>(false);
  const [aiSummary, setAiSummary] = useState<string>("");
  const [aiSummaryGeneratedAt, setAiSummaryGeneratedAt] = useState<Date | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  
  // Goal templates state
  const [templatesDialogOpen, setTemplatesDialogOpen] = useState<boolean>(false);
  const [editingTemplate, setEditingTemplate] = useState<GoalTemplate | null>(null);
  const [newTemplateName, setNewTemplateName] = useState<string>("");
  const [newTemplateDescription, setNewTemplateDescription] = useState<string>("");
  const [newTemplateCategory, setNewTemplateCategory] = useState<string>("general");
  const [newTemplatePriority, setNewTemplatePriority] = useState<string>("personal");
  const [newTemplateDuration, setNewTemplateDuration] = useState<string>("");
  const [newTemplateTeamId, setNewTemplateTeamId] = useState<string>("");

  // Get goal templates
  const { data: goalTemplates = [], isLoading: templatesLoading } = useQuery<GoalTemplate[]>({
    queryKey: ["/api/goal-templates"],
    enabled: templatesDialogOpen,
  });

  // Create template mutation
  const createTemplateMutation = useMutation({
    mutationFn: async (template: { name: string; description?: string; category?: string; priority?: string; defaultDurationDays?: number; teamId?: string }) => {
      const res = await apiRequest("POST", "/api/goal-templates", template);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/goal-templates"] });
      resetTemplateForm();
      toast({ title: "Success", description: "Goal template created" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create template", variant: "destructive" });
    },
  });

  // Update template mutation
  const updateTemplateMutation = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; name?: string; description?: string; category?: string; priority?: string; defaultDurationDays?: number; teamId?: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goal-templates/${id}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/goal-templates"] });
      setEditingTemplate(null);
      resetTemplateForm();
      toast({ title: "Success", description: "Goal template updated" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update template", variant: "destructive" });
    },
  });

  // Delete template mutation
  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/goal-templates/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/goal-templates"] });
      toast({ title: "Success", description: "Goal template deleted" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
    },
  });

  const resetTemplateForm = () => {
    setNewTemplateName("");
    setNewTemplateDescription("");
    setNewTemplateCategory("general");
    setNewTemplatePriority("personal");
    setNewTemplateDuration("");
    setNewTemplateTeamId("");
    setEditingTemplate(null);
  };

  const handleSaveTemplate = () => {
    if (!newTemplateName.trim()) {
      toast({ title: "Error", description: "Template name is required", variant: "destructive" });
      return;
    }
    
    if (!newTemplateTeamId) {
      toast({ title: "Error", description: "Please select a team for this template", variant: "destructive" });
      return;
    }
    
    const templateData = {
      name: newTemplateName.trim(),
      description: newTemplateDescription.trim() || undefined,
      category: newTemplateCategory,
      priority: newTemplatePriority,
      defaultDurationDays: newTemplateDuration ? parseInt(newTemplateDuration) : undefined,
      teamId: newTemplateTeamId,
    };

    if (editingTemplate) {
      updateTemplateMutation.mutate({ id: editingTemplate.id, ...templateData });
    } else {
      createTemplateMutation.mutate(templateData);
    }
  };

  const handleEditTemplate = (template: GoalTemplate) => {
    setEditingTemplate(template);
    setNewTemplateName(template.name);
    setNewTemplateDescription(template.description || "");
    setNewTemplateCategory(template.category || "general");
    setNewTemplatePriority(template.priority || "personal");
    setNewTemplateDuration(template.defaultDurationDays?.toString() || "");
    setNewTemplateTeamId(template.teamId || "");
  };

  // Get team members for current team
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId
  });

  // Get ALL company members for company-level goal avatars
  // This ensures we can show profile photos for goals assigned to users on any team
  const { data: allCompanyMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", "ALL", "members"],
  });

  // Get goals for current team (key includes showArchived so cached separately; queryFn builds correct URL)
  const { data: goals, isLoading } = useQuery<GoalWithMilestones[]>({
    queryKey: ["/api/teams", selectedTeamId, "goals", showArchived],
    queryFn: async () => {
      const url = `/api/teams/${selectedTeamId}/goals${showArchived ? '?includeArchived=true' : ''}`;
      const res = await apiRequest("GET", url);
      return res.json();
    },
    enabled: !!selectedTeamId
  });

  // Goals status counts for the celebratory closure tracker at the top of the page
  const { data: goalStats } = useQuery<{
    statusBreakdown: { status: string; count: number }[];
    total: number;
    closed: number;
    completed: number;
  }>({
    queryKey: ["/api/teams", selectedTeamId, "goals", "stats"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/teams/${selectedTeamId}/goals/stats`);
      return res.json();
    },
    enabled: !!selectedTeamId,
  });

  // Get company-level goals (goals with companyPriority set).
  // Key includes the active companyId so switching orgs doesn't render the
  // previous org's cached company goals while the refetch is in flight, and so
  // a stale `req.user` worker can't serve another org's data into this cache.
  const { data: companyLevelGoals = [] } = useQuery<GoalWithMilestones[]>({
    queryKey: ["/api/goals/company-level", user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/goals/company-level${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: !!user?.companyId,
  });
  
  // State for company goals section
  const [companyGoalsExpanded, setCompanyGoalsExpanded] = useState<boolean>(false);

  // AI Summary mutation
  const generateAiSummaryMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/teams/${selectedTeamId}/goals/ai-summary`);
      return await res.json();
    },
    onSuccess: (data) => {
      console.log("AI Summary Response:", data);
      const summaryText = data.aiSummary || data.summary || "";
      console.log("Setting aiSummary to:", summaryText);
      if (summaryText) {
        setAiSummary(summaryText);
        setAiSummaryGeneratedAt(new Date(data.generatedAt));
        setAiSummaryExpanded(true);
        toast({
          title: "AI Summary Generated",
          description: "Your team goals summary is ready",
        });
      } else {
        console.error("No summary in response:", data);
        toast({
          title: "Error",
          description: "AI summary was empty",
          variant: "destructive",
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to generate AI summary",
        variant: "destructive",
      });
    },
  });

  // Reset AI summary when team changes
  useEffect(() => {
    setAiSummary("");
    setAiSummaryGeneratedAt(null);
    setAiSummaryExpanded(false);
  }, [selectedTeamId]);

  // Apply ?status=<status> from the URL once on mount so deep-links
  // (e.g. from the Day Zero closure tracker widget) land on the right filter.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get("status");
    const allowed = new Set(["all", "on_track", "off_track", "completed", "failed", "cancelled"]);
    if (statusParam && allowed.has(statusParam)) {
      setStatusFilter(statusParam);
      // Strip the param so re-renders / refreshes don't keep re-asserting it.
      params.delete("status");
      const rest = params.toString();
      const newUrl = window.location.pathname + (rest ? `?${rest}` : "");
      window.history.replaceState(null, "", newUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set default assignee to current user (wrapped in useEffect to avoid setState during render)
  useEffect(() => {
    if (user?.id && quickGoalAssignee === "unassigned") {
      setQuickGoalAssignee(user.id);
    }
  }, [user?.id, quickGoalAssignee]);

  // Create goal mutation (for quick create form)
  const createGoalMutation = useMutation({
    mutationFn: async (goalData: any) => {
      const res = await apiRequest("POST", "/api/goals", goalData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      setQuickGoalTitle("");
      setQuickGoalAssignee(user?.id || "unassigned");
      setQuickGoalPriority("personal");
      setQuickGoalCompanyPriority(null);
      setQuickGoalTargetDate("");
      toast({
        title: "Success",
        description: "Goal created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create goal",
        variant: "destructive",
      });
    },
  });

  // Inline goal creation mutation (for per-owner inline forms)
  const inlineCreateGoalMutation = useMutation({
    mutationFn: async (goalData: any) => {
      const res = await apiRequest("POST", "/api/goals", goalData);
      return await res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      // Clear the title for this owner but keep the form open
      const assigneeId = variables.assigneeId || 'unassigned';
      setInlineGoalTitles(prev => ({
        ...prev,
        [assigneeId]: ""
      }));
      toast({
        title: "Success",
        description: "Goal added successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create goal",
        variant: "destructive",
      });
    },
  });

  // Update goal status mutation
  const updateGoalStatusMutation = useMutation({
    mutationFn: async ({ goalId, status }: { goalId: string; status: string }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal status updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal status",
        variant: "destructive",
      });
    },
  });

  // Reorder goals within owner section mutation
  const reorderGoalsMutation = useMutation({
    mutationFn: async ({ ownerId, goalIds }: { ownerId: string; goalIds: string[] }) => {
      const res = await apiRequest("POST", "/api/goals/reorder", { ownerId, goalIds });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to reorder goals",
        variant: "destructive",
      });
    },
  });

  // DnD sensors for drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Update goal assignee mutation
  const updateGoalAssigneeMutation = useMutation({
    mutationFn: async ({ goalId, assigneeId }: { goalId: string; assigneeId: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal assignee updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal assignee",
        variant: "destructive",
      });
    },
  });

  // Update goal target date mutation
  const updateGoalTargetDateMutation = useMutation({
    mutationFn: async ({ goalId, dueDate }: { goalId: string; dueDate: string | null }) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, { dueDate });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal target date updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal target date",
        variant: "destructive",
      });
    },
  });

  // Update goal priority mutation
  const updateGoalPriorityMutation = useMutation({
    mutationFn: async ({ goalId, priority }: { goalId: string; priority: string }) => {
      const updates: any = { priority };
      if (priority === 'company') {
        // Compute the next available companyPriority number from existing company-level goals
        const maxPriority = (companyLevelGoals || []).reduce((max, g: any) => {
          const p = g.companyPriority ?? 0;
          return p > max ? p : max;
        }, 0);
        updates.companyPriority = maxPriority + 1;
      } else {
        updates.companyPriority = null;
      }
      const res = await apiRequest("PATCH", `/api/goals/${goalId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/goals/company-level"] });
      queryClient.invalidateQueries({ queryKey: ["/api/goals/company-level", user?.companyId] });
      toast({
        title: "Success",
        description: "Goal priority updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update goal priority",
        variant: "destructive",
      });
    },
  });

  // Delete goal mutation
  const deleteGoalMutation = useMutation({
    mutationFn: async (goalId: string) => {
      const res = await apiRequest("DELETE", `/api/goals/${goalId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Goal deleted successfully",
      });
      setDeleteDialogOpen(false);
      setGoalToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete goal",
        variant: "destructive",
      });
      setDeleteDialogOpen(false);
      setGoalToDelete(null);
    },
  });

  // Clone goal from template mutation
  const cloneGoalMutation = useMutation({
    mutationFn: async ({ sourceGoalId, targetTeamIds, targetAssigneeId }: { 
      sourceGoalId: string; 
      targetTeamIds: string[]; 
      targetAssigneeId?: string;
    }) => {
      const res = await apiRequest("POST", `/api/goals/${sourceGoalId}/clone`, {
        targetTeamIds,
        targetAssigneeId,
      });
      return await res.json();
    },
    onSuccess: (newGoal) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      setTemplatesDialogOpen(false);
      toast({
        title: "Success",
        description: "Goal created from template successfully",
      });
      // Navigate to the new goal
      setLocation(`/goals/${newGoal.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create goal from template",
        variant: "destructive",
      });
    },
  });

  // Handlers for delete confirmation
  const handleDeleteClick = (goal: GoalWithMilestones) => {
    setGoalToDelete(goal);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (goalToDelete) {
      deleteGoalMutation.mutate(goalToDelete.id);
    }
  };

  // Archive all goals in terminal states (completed, failed, cancelled)
  const archiveTerminalGoalsMutation = useMutation({
    mutationFn: async () => {
      const terminalGoals = goals?.filter(goal => 
        terminalStatuses.includes(goal.status || '') && !(goal as any).archived
      ) || [];
      const archivePromises = terminalGoals.map(goal =>
        apiRequest("PATCH", `/api/goals/${goal.id}`, { archived: true })
      );
      await Promise.all(archivePromises);
      return terminalGoals.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: `Archived ${count} goal${count !== 1 ? 's' : ''} in final state`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive goals",
        variant: "destructive",
      });
    },
  });

  // Toggle milestone completion
  const toggleMilestoneMutation = useMutation({
    mutationFn: async ({ milestoneId, completed }: { milestoneId: string; completed: boolean }) => {
      return apiRequest('PATCH', `/api/milestones/${milestoneId}`, { 
        completed, 
        completedAt: completed ? new Date() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "goals"] });
      toast({
        title: "Success",
        description: "Milestone updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update milestone",
        variant: "destructive"
      });
    },
  });

  // Handle goal creation
  const handleCreateGoal = () => {
    if (!quickGoalTitle.trim()) {
      toast({
        title: "Error",
        description: "Goal title is required",
        variant: "destructive",
      });
      return;
    }

    // Don't allow goal creation when "All Teams" is selected
    if (selectedTeamId === "ALL") {
      toast({
        title: "Error",
        description: "Please select a specific team to create a goal",
        variant: "destructive",
      });
      return;
    }

    const assigneeId = quickGoalAssignee === "unassigned" ? null : quickGoalAssignee;
    const dueDate = quickGoalTargetDate ? quickGoalTargetDate : null;

    createGoalMutation.mutate({
      title: quickGoalTitle,
      description: "",
      status: "on_track",
      assigneeId,
      dueDate,
      priority: quickGoalPriority,
      companyPriority: quickGoalPriority === "company" ? quickGoalCompanyPriority : null,
      teamIds: selectedTeamId ? [selectedTeamId] : []
    });
  };

  // Helper function to get assignee name
  // Checks both team members and all company members for company-level goals
  const getAssigneeName = (assigneeId: string) => {
    if (!assigneeId) return "Unassigned";
    let member = teamMembers?.find(m => m.id === assigneeId);
    // If not found, check all company members (for company-level goals)
    if (!member && allCompanyMembers) {
      member = allCompanyMembers.find(m => m.id === assigneeId);
    }
    return member?.name || "Unknown";
  };

  // Helper function to get assignee profile photo URL
  // Checks both team members and all company members for company-level goals
  const getAssigneePhotoUrl = (assigneeId: string): string | undefined => {
    if (!assigneeId) return undefined;
    // First check team members for the current team
    let member = teamMembers?.find(m => m.id === assigneeId);
    // If not found, check all company members (for company-level goals)
    if (!member && allCompanyMembers) {
      member = allCompanyMembers.find(m => m.id === assigneeId);
    }
    if (member?.profilePhotoPath) {
      return member.profilePhotoPath;
    }
    return undefined;
  };

  // Filter and sort goals based on search, filters, and sorting
  const filteredGoals = (() => {
    // First deduplicate goals by ID (multi-team goals may appear multiple times)
    const uniqueGoals = goals ? Array.from(new Map(goals.map(g => [g.id, g])).values()) : [];
    
    const filtered = uniqueGoals.filter(goal => {
      const matchesSearch = goal.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           (goal.description || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || goal.status === statusFilter;
      const matchesPriority = priorityFilter === "all" || (goal as any).priority === priorityFilter;
      
      // Filter based on archive view mode
      const isArchived = Boolean((goal as any).archived);
      const matchesArchiveView = showArchived 
        ? isArchived // Show only archived goals
        : !isArchived; // Show only non-archived goals (includes undefined/null archived values)
      
      const matchesUser = selectedUserIds.length === 0 || (goal.assigneeId && selectedUserIds.includes(goal.assigneeId));
      return matchesSearch && matchesStatus && matchesPriority && matchesArchiveView && matchesUser;
    });

    // Apply sorting
    if (sortBy === "none") return filtered;

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "person":
          const aAssignee = getAssigneeName(a.assigneeId || "");
          const bAssignee = getAssigneeName(b.assigneeId || "");
          return aAssignee.localeCompare(bAssignee);
        
        case "dueDate":
          const aDate = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
          const bDate = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
          return aDate - bDate;
        
        case "priority":
          const priorityOrder: Record<string, number> = { "company": 0, "team": 1, "personal": 2 };
          const aPriority = priorityOrder[(a as any).priority || "personal"] ?? 2;
          const bPriority = priorityOrder[(b as any).priority || "personal"] ?? 2;
          return aPriority - bPriority;
        
        case "status":
          const statusOrder: Record<string, number> = { "off_track": 0, "on_track": 1, "completed": 2, "failed": 3, "cancelled": 4 };
          const aStatus = statusOrder[a.status || "on_track"] ?? 1;
          const bStatus = statusOrder[b.status || "on_track"] ?? 1;
          return aStatus - bStatus;
        
        default:
          return 0;
      }
    });
  })();

  useEffect(() => {
    setDisplayLimit(GOALS_PER_PAGE);
  }, [searchQuery, statusFilter, priorityFilter, selectedUserIds, showArchived, sortBy, selectedTeamId]);

  // Count goals in terminal states (completed, failed, cancelled) that are not yet archived
  const archivableGoalsCount = goals?.filter(goal => 
    terminalStatuses.includes(goal.status || '') && !(goal as any).archived
  ).length || 0;

  // Toggle owner section collapse
  const toggleOwnerCollapse = (ownerId: string) => {
    setCollapsedOwners(prev => ({
      ...prev,
      [ownerId]: !prev[ownerId]
    }));
  };

  // Toggle goal row expansion (to show milestones)
  const toggleGoalExpand = (goalId: string) => {
    setExpandedGoals(prev => ({
      ...prev,
      [goalId]: !prev[goalId]
    }));
  };

  // Count ALL company-level goals (unfiltered) for dynamic priority selector
  // This ensures the priority range doesn't shrink when filters are applied
  const allCompanyGoalsCount = goals?.filter(goal => 
    (goal as any).priority === 'company' && !(goal as any).archived
  ).length || 0;

  // Filter company-level goals for the top section (display purposes)
  const companyGoals = filteredGoals
    .filter(goal => (goal as any).priority === 'company')
    .sort((a, b) => {
      const aPriority = (a as any).companyPriority ?? 999;
      const bPriority = (b as any).companyPriority ?? 999;
      return aPriority - bPriority;
    });

  // Live viewer presence for visible goals (who has the detail page open).
  const watchingGoals = useMemo(
    () => filteredGoals.map((g) => ({ type: 'goal' as const, id: g.id })),
    [filteredGoals]
  );
  const { entityViewersMap: goalViewersMap } = usePresence({ watchingEntities: watchingGoals });

  // Get inline goal title for a specific owner
  const getInlineGoalTitle = (ownerId: string) => inlineGoalTitles[ownerId] || "";
  
  // Set inline goal title for a specific owner
  const setInlineGoalTitle = (ownerId: string, title: string) => {
    setInlineGoalTitles(prev => ({
      ...prev,
      [ownerId]: title
    }));
  };

  // Create inline goal for a specific owner
  const createInlineGoal = (assigneeId: string) => {
    const title = getInlineGoalTitle(assigneeId);
    if (!title.trim()) {
      toast({
        title: "Error",
        description: "Goal title is required",
        variant: "destructive",
      });
      return;
    }

    if (selectedTeamId === "ALL") {
      toast({
        title: "Error",
        description: "Please select a specific team to create a goal",
        variant: "destructive",
      });
      return;
    }

    // Use the dedicated inline mutation that keeps form open
    inlineCreateGoalMutation.mutate({
      title: title,
      description: "",
      status: "on_track",
      assigneeId: assigneeId === 'unassigned' ? null : assigneeId,
      dueDate: null,
      priority: "personal",
      teamIds: selectedTeamId ? [selectedTeamId] : []
    });
  };

  // Group goals by owner - include all team members
  const groupedGoals = (() => {
    if (!groupByOwner) return null;
    
    const groups: Record<string, { owner: { id: string; name: string; profilePhoto?: string | null }; goals: GoalWithMilestones[] }> = {};
    const personFilterActive = selectedUserIds.length > 0;
    const selectedUserIdSet = new Set(selectedUserIds);
    
    // First, add team members as groups (even if they have no goals).
    // When a person filter is active, only include the selected people.
    teamMembers?.forEach(member => {
      if (personFilterActive && !selectedUserIdSet.has(member.id)) return;
      groups[member.id] = {
        owner: {
          id: member.id,
          name: member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Unknown',
          profilePhoto: member.profilePhotoPath || null
        },
        goals: []
      };
    });
    
    // Add unassigned group. When a person filter is active, only include
    // it if "unassigned" is part of the selected set.
    if (!personFilterActive || selectedUserIdSet.has('unassigned')) {
      groups['unassigned'] = {
        owner: {
          id: 'unassigned',
          name: 'Unassigned',
          profilePhoto: null
        },
        goals: []
      };
    }
    
    // Assign goals to their owners
    filteredGoals.forEach(goal => {
      const assigneeId = goal.assigneeId || 'unassigned';
      if (groups[assigneeId]) {
        groups[assigneeId].goals.push(goal);
      } else if (groups['unassigned']) {
        // If assignee not found in seeded groups (edge case), add to unassigned
        // when it exists. When a person filter excludes 'unassigned', skip.
        groups['unassigned'].goals.push(goal);
      }
    });
    
    // Sort goals within each group by ownerPriority
    Object.values(groups).forEach(group => {
      group.goals.sort((a, b) => {
        const aPriority = (a as any).ownerPriority ?? 999;
        const bPriority = (b as any).ownerPriority ?? 999;
        return aPriority - bPriority;
      });
    });
    
    // Sort groups: Unassigned last, then alphabetically by owner name
    return Object.values(groups).sort((a, b) => {
      if (a.owner.id === 'unassigned') return 1;
      if (b.owner.id === 'unassigned') return -1;
      return a.owner.name.localeCompare(b.owner.name);
    });
  })();

  const getStatusOption = (status: string) => statusOptions.find(opt => opt.value === status) || statusOptions[0];
  const getPriorityOption = (priority: string) => priorityOptions.find(opt => opt.value === priority) || priorityOptions[0];


  // Set default target date to today if not set
  const defaultTargetDate = quickGoalTargetDate || format(new Date(), 'yyyy-MM-dd');

  // Set default assignee to current user
  const defaultAssignee = quickGoalAssignee === "unassigned" ? (user?.id || "unassigned") : quickGoalAssignee;

  return (
    <div className={embedded ? "h-full" : "flex h-screen overflow-hidden bg-background"}>
      {!embedded && (
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
      )}
      
      <div className={embedded ? "h-full flex flex-col" : "flex-1 flex flex-col overflow-hidden"}>
        {!embedded && (
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
            teamBarActions={
              <>
              <div className="flex items-center space-x-2">
                <label htmlFor="goal-archive-toggle" className="text-xs text-muted-foreground cursor-pointer">
                  Archived
                </label>
                <input
                  id="goal-archive-toggle"
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="w-3.5 h-3.5 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                  data-testid="toggle-show-archived-goals"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-1 text-xs h-7"
                onClick={() => setTemplatesDialogOpen(true)}
                data-testid="button-goal-templates"
              >
                <FileText className="h-3 w-3" />
                Templates
              </Button>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1 text-xs h-7"
                    data-testid="button-toggle-filters"
                  >
                    <Filter className="h-3 w-3" />
                    Filter
                    {(statusFilter !== "all" || priorityFilter !== "all" || selectedUserIds.length > 0) && (
                      <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                        {[statusFilter !== "all", priorityFilter !== "all", selectedUserIds.length > 0].filter(Boolean).length}
                      </Badge>
                    )}
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3" align="end">
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-full h-8 text-xs" data-testid="select-status-filter">
                          <SelectValue placeholder="All Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Status</SelectItem>
                          {statusOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Level</label>
                      <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                        <SelectTrigger className="w-full h-8 text-xs" data-testid="select-priority-filter">
                          <SelectValue placeholder="All Level" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Level</SelectItem>
                          {priorityOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Sort by</label>
                      <Select value={sortBy} onValueChange={setSortBy}>
                        <SelectTrigger className="w-full h-8 text-xs" data-testid="select-sort-by">
                          <SelectValue placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Sorting</SelectItem>
                          <SelectItem value="person">Sort by Person</SelectItem>
                          <SelectItem value="dueDate">Sort by Due Date</SelectItem>
                          <SelectItem value="priority">Sort by Priority</SelectItem>
                          <SelectItem value="status">Sort by Status</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {selectedTeamId === "ALL" && allCompanyMembers && allCompanyMembers.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Filter by People</label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full h-8 text-xs gap-2 justify-start">
                              <Users className="h-3.5 w-3.5" />
                              {selectedUserIds.length === 0 
                                ? "All People" 
                                : `${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'person' : 'people'} selected`}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-72 p-0" align="start">
                            <div className="p-2 border-b">
                              <Input
                                placeholder="Search people..."
                                className="h-8 text-xs"
                                value={userSearchQuery}
                                onChange={(e) => setUserSearchQuery(e.target.value)}
                              />
                            </div>
                            <div className="max-h-60 overflow-y-auto p-1">
                              {allCompanyMembers
                                .filter(member => {
                                  if (!userSearchQuery) return true;
                                  const name = (member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || '').toLowerCase();
                                  return name.includes(userSearchQuery.toLowerCase());
                                })
                                .map((member) => {
                                  const memberName = member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Unknown';
                                  return (
                                    <div
                                      key={member.id}
                                      className={cn(
                                        "flex items-center gap-2 px-2 py-1.5 rounded-sm cursor-pointer text-xs hover:bg-accent",
                                        selectedUserIds.includes(member.id) && "bg-accent"
                                      )}
                                      onClick={() => {
                                        setSelectedUserIds(prev => 
                                          prev.includes(member.id)
                                            ? prev.filter(id => id !== member.id)
                                            : [...prev, member.id]
                                        );
                                      }}
                                    >
                                      <Checkbox
                                        checked={selectedUserIds.includes(member.id)}
                                        className="h-3.5 w-3.5"
                                      />
                                      <Avatar className="h-5 w-5">
                                        {member.profilePhotoPath && (
                                          <AvatarImage src={member.profilePhotoPath} />
                                        )}
                                        <AvatarFallback className="text-[9px]">
                                          {memberName.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span className="truncate">{memberName}</span>
                                    </div>
                                  );
                                })}
                            </div>
                            {selectedUserIds.length > 0 && (
                              <div className="p-2 border-t">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="w-full h-7 text-xs"
                                  onClick={() => setSelectedUserIds([])}
                                >
                                  Clear selection
                                </Button>
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </>
          }
        />
        )}
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="w-full space-y-4 sm:space-y-6">
            {selectedTeamId ? (
              <div className="space-y-6">
                {/* Title at the very top */}
                <div className="border-b border-border pb-4">
                  <h1 className="text-3xl sm:text-4xl font-bold text-foreground flex items-center gap-3">
                    <Target className="h-8 w-8 text-cyan-500" />
                    Goals
                  </h1>
                  <div className="flex items-center justify-between mt-3">
                    <p className="text-muted-foreground text-base">
                      Track team objectives and progress
                    </p>
                    <div className="flex items-center flex-wrap gap-x-4 gap-y-2">
                      <div className="flex items-center space-x-2 text-muted-foreground">
                        <Target className="h-5 w-5" />
                        <span className="text-sm font-medium">
                          {showArchived ? 'Archived: ' : ''}{filteredGoals.length} goal{filteredGoals.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {(() => {
                        const now = new Date();
                        const quarterEnd = endOfQuarter(now);
                        const quarterStart = startOfQuarter(now);
                        const daysLeft = Math.max(0, differenceInDays(quarterEnd, now));
                        const quarterLabel = `Q${getQuarter(now)}`;
                        const totalDays = Math.max(1, differenceInDays(quarterEnd, quarterStart));
                        const elapsed = Math.max(0, Math.min(totalDays, differenceInDays(now, quarterStart)));
                        const progressPct = Math.round((elapsed / totalDays) * 100);

                        // Urgency tiers — calmer with lots of time, warmer as the deadline nears.
                        const urgent = daysLeft <= 7;
                        const soon = daysLeft > 7 && daysLeft <= 21;
                        const theme = urgent
                          ? {
                              wrap: "border-red-500/40 bg-gradient-to-br from-red-500/15 via-orange-500/10 to-amber-500/15 dark:from-red-500/25 dark:via-orange-500/15 dark:to-amber-500/20",
                              ring: "ring-red-500/30",
                              accent: "text-red-600 dark:text-red-400",
                              iconBg: "bg-red-500/15 text-red-600 dark:text-red-400",
                              bar: "bg-gradient-to-r from-orange-500 to-red-500",
                              Icon: Flame,
                              pulse: true,
                            }
                          : soon
                            ? {
                                wrap: "border-amber-500/40 bg-gradient-to-br from-amber-400/15 via-amber-300/10 to-yellow-400/15 dark:from-amber-500/20 dark:via-amber-400/10 dark:to-yellow-500/15",
                                ring: "ring-amber-500/30",
                                accent: "text-amber-600 dark:text-amber-400",
                                iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                                bar: "bg-gradient-to-r from-yellow-400 to-amber-500",
                                Icon: CalendarClock,
                                pulse: false,
                              }
                            : {
                                wrap: "border-cyan-500/40 bg-gradient-to-br from-cyan-400/15 via-sky-300/10 to-emerald-400/15 dark:from-cyan-500/20 dark:via-sky-500/10 dark:to-emerald-500/15",
                                ring: "ring-cyan-500/30",
                                accent: "text-cyan-600 dark:text-cyan-400",
                                iconBg: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
                                bar: "bg-gradient-to-r from-cyan-400 to-emerald-500",
                                Icon: Rocket,
                                pulse: false,
                              };
                        const { Icon } = theme;
                        return (
                          <div
                            className={cn(
                              "flex items-center gap-3 rounded-xl border px-3 py-2 shadow-sm ring-1 ring-inset transition-colors",
                              theme.wrap,
                              theme.ring,
                            )}
                            data-testid="badge-quarter-countdown"
                          >
                            <div
                              className={cn(
                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                                theme.iconBg,
                                theme.pulse && "animate-pulse",
                              )}
                            >
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              {daysLeft === 0 ? (
                                <div className={cn("text-sm font-extrabold leading-tight", theme.accent)}>
                                  Last day of {quarterLabel}! 🎉
                                </div>
                              ) : (
                                <div className="flex items-baseline gap-1.5 leading-none">
                                  <span className={cn("text-2xl font-extrabold tabular-nums", theme.accent)}>
                                    {daysLeft}
                                  </span>
                                  <span className="text-xs font-semibold text-foreground/80">
                                    day{daysLeft !== 1 ? "s" : ""} left in
                                  </span>
                                  <span className={cn("text-sm font-bold", theme.accent)}>
                                    {quarterLabel}
                                  </span>
                                </div>
                              )}
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/10 sm:w-32">
                                  <div
                                    className={cn("h-full rounded-full transition-all", theme.bar)}
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                                <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                                  {progressPct}% through
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                      
                      <div className="flex items-center space-x-3">
                        {!showArchived && archivableGoalsCount > 0 && (
                          <Button
                            onClick={() => archiveTerminalGoalsMutation.mutate()}
                            disabled={archiveTerminalGoalsMutation.isPending}
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            data-testid="button-archive-terminal-goals"
                          >
                            {archiveTerminalGoalsMutation.isPending ? 'Archiving...' : `Archive ${archivableGoalsCount} Final`}
                          </Button>
                        )}
                        
                        {viewMode === "list" && (
                          <div className="flex items-center space-x-2">
                            <label htmlFor="goal-group-toggle" className="text-sm text-muted-foreground cursor-pointer">
                              Group by Owner
                            </label>
                            <input
                              id="goal-group-toggle"
                              type="checkbox"
                              checked={groupByOwner}
                              onChange={(e) => setGroupByOwner(e.target.checked)}
                              className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                              data-testid="toggle-group-by-owner"
                            />
                          </div>
                        )}
                        
                        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "list" | "calendar")}>
                          <TabsList className="h-8">
                            <TabsTrigger value="list" className="h-7 px-2 text-xs" data-testid="tab-list-view">
                              <List className="h-3.5 w-3.5 mr-1" />
                              List
                            </TabsTrigger>
                            <TabsTrigger value="calendar" className="h-7 px-2 text-xs" data-testid="tab-calendar-view">
                              <CalendarDays className="h-3.5 w-3.5 mr-1" />
                              Calendar
                            </TabsTrigger>
                          </TabsList>
                        </Tabs>
                        
                      </div>
                    </div>
                  </div>
                </div>

                {/* 🎯 Quarter Closure Tracker - status counts + progress toward 100% closure */}
                {goalStats && goalStats.total > 0 && (() => {
                  const closurePct = Math.round((goalStats.closed / goalStats.total) * 100);
                  const completionPct = Math.round((goalStats.completed / goalStats.total) * 100);
                  const remaining = goalStats.total - goalStats.closed;
                  const isVictory = closurePct >= 100;
                  const isOnFire = closurePct >= 75 && closurePct < 100;

                  const statusMeta: Record<string, {
                    label: string;
                    emoji: string;
                    icon: React.ReactNode;
                    cardClass: string;
                    iconClass: string;
                    countClass: string;
                    ringClass: string;
                  }> = {
                    on_track: {
                      label: "On Track",
                      emoji: "🚀",
                      icon: <TrendingUp className="h-4 w-4" />,
                      cardClass: "bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-800 hover:border-cyan-400",
                      iconClass: "text-cyan-600 dark:text-cyan-400",
                      countClass: "text-cyan-700 dark:text-cyan-300",
                      ringClass: "ring-cyan-500",
                    },
                    off_track: {
                      label: "Off Track",
                      emoji: "⚠️",
                      icon: <Circle className="h-4 w-4" />,
                      cardClass: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 hover:border-amber-400",
                      iconClass: "text-amber-600 dark:text-amber-400",
                      countClass: "text-amber-700 dark:text-amber-300",
                      ringClass: "ring-amber-500",
                    },
                    completed: {
                      label: "Completed",
                      emoji: "🏆",
                      icon: <CheckCircle2 className="h-4 w-4" />,
                      cardClass: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 hover:border-emerald-400",
                      iconClass: "text-emerald-600 dark:text-emerald-400",
                      countClass: "text-emerald-700 dark:text-emerald-300",
                      ringClass: "ring-emerald-500",
                    },
                    failed: {
                      label: "Failed",
                      emoji: "💔",
                      icon: <X className="h-4 w-4" />,
                      cardClass: "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 hover:border-rose-400",
                      iconClass: "text-rose-600 dark:text-rose-400",
                      countClass: "text-rose-700 dark:text-rose-300",
                      ringClass: "ring-rose-500",
                    },
                    cancelled: {
                      label: "Cancelled",
                      emoji: "🚫",
                      icon: <X className="h-4 w-4" />,
                      cardClass: "bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 hover:border-slate-400",
                      iconClass: "text-slate-600 dark:text-slate-400",
                      countClass: "text-slate-700 dark:text-slate-300",
                      ringClass: "ring-slate-500",
                    },
                  };

                  return (
                    <Card
                      className={cn(
                        "border-2 overflow-hidden relative",
                        isVictory
                          ? "border-emerald-400 dark:border-emerald-600 bg-gradient-to-br from-emerald-50 via-cyan-50 to-amber-50 dark:from-emerald-950/40 dark:via-cyan-950/40 dark:to-amber-950/40"
                          : isOnFire
                            ? "border-orange-300 dark:border-orange-700 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 dark:from-orange-950/30 dark:via-amber-950/30 dark:to-rose-950/30"
                            : "border-border/60 bg-gradient-to-br from-card to-muted/30",
                      )}
                      data-testid="card-goal-quarter-tracker"
                    >
                      <CardContent className="p-4 sm:p-5 space-y-4">
                        {/* Closure Progress Header */}
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex-1 min-w-[200px]">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-2xl" aria-hidden="true">
                                {isVictory ? "🎉" : isOnFire ? "🔥" : closurePct >= 50 ? "💪" : "🎯"}
                              </span>
                              <h3 className="text-base sm:text-lg font-bold text-foreground" data-testid="text-closure-headline">
                                {isVictory
                                  ? "Quarter Crushed — 100% Closed!"
                                  : isOnFire
                                    ? `So close! ${remaining} more to 100%`
                                    : closurePct >= 50
                                      ? `Halfway there — ${remaining} left to close`
                                      : `${closurePct}% closed · let's go!`}
                              </h3>
                            </div>
                            <p className="text-xs sm:text-sm text-muted-foreground">
                              <span className="font-semibold text-foreground" data-testid="text-closed-count">{goalStats.closed}</span>
                              <span> of </span>
                              <span className="font-semibold text-foreground">{goalStats.total}</span>
                              <span> goals closed this quarter</span>
                              {goalStats.completed > 0 && (
                                <span className="ml-1">
                                  · <span className="font-semibold text-emerald-600 dark:text-emerald-400">{goalStats.completed}</span> completed 🏆
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <div
                              className={cn(
                                "text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums",
                                isVictory
                                  ? "bg-gradient-to-r from-emerald-500 to-cyan-500 bg-clip-text text-transparent"
                                  : isOnFire
                                    ? "bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text text-transparent"
                                    : "text-foreground",
                              )}
                              data-testid="text-closure-percent"
                            >
                              {closurePct}%
                            </div>
                            <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                              Closure rate
                            </div>
                          </div>
                        </div>

                        {/* Progress bar to 100% */}
                        <div className="relative">
                          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-700 ease-out relative",
                                isVictory
                                  ? "bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-500"
                                  : isOnFire
                                    ? "bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 animate-pulse"
                                    : closurePct >= 50
                                      ? "bg-gradient-to-r from-cyan-400 to-emerald-500"
                                      : "bg-gradient-to-r from-cyan-400 to-blue-500",
                              )}
                              style={{ width: `${Math.min(100, closurePct)}%` }}
                              data-testid="bar-closure-progress"
                            />
                          </div>
                          {/* Completed (won) sub-segment marker */}
                          {completionPct > 0 && completionPct < closurePct && (
                            <div
                              className="absolute top-0 h-3 border-r-2 border-white/70 dark:border-black/40"
                              style={{ left: `${Math.min(100, completionPct)}%` }}
                              title={`${completionPct}% completed`}
                            />
                          )}
                        </div>

                        {/* Status count cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                          {goalStats.statusBreakdown.map((sb) => {
                            const meta = statusMeta[sb.status];
                            if (!meta) return null;
                            const isActive = statusFilter === sb.status;
                            return (
                              <button
                                key={sb.status}
                                type="button"
                                onClick={() => setStatusFilter(isActive ? "all" : sb.status)}
                                aria-pressed={isActive}
                                className={cn(
                                  "text-left rounded-xl border px-3 py-2.5 transition-all hover:scale-[1.03] hover:shadow-md cursor-pointer",
                                  meta.cardClass,
                                  isActive && `ring-2 ring-offset-2 ring-offset-background ${meta.ringClass} shadow-md scale-[1.03]`,
                                )}
                                data-testid={`stat-goal-status-${sb.status}`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={cn("flex-shrink-0", meta.iconClass)}>{meta.icon}</span>
                                    <span className="text-[11px] font-semibold uppercase tracking-wider truncate text-foreground/80">
                                      <span className="mr-1" aria-hidden="true">{meta.emoji}</span>
                                      {meta.label}
                                    </span>
                                  </div>
                                  <span className={cn("text-xl font-bold flex-shrink-0 tabular-nums", meta.countClass)}>
                                    {sb.count}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}

                {/* AI Summary Banner */}
                {selectedTeamId && selectedTeamId !== "ALL" && (
                  <Collapsible open={aiSummaryExpanded} onOpenChange={setAiSummaryExpanded}>
                    <Card className="border border-purple-200 dark:border-purple-800 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30">
                      <CollapsibleTrigger asChild>
                        <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-purple-100/50 dark:hover:bg-purple-900/20 transition-colors" data-testid="button-toggle-ai-summary">
                          <div className="flex items-center space-x-2">
                            <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                            <span className="text-sm font-medium text-purple-700 dark:text-purple-300">AI Goals Summary</span>
                            {aiSummaryGeneratedAt && (
                              <span className="text-xs text-muted-foreground">
                                (Generated {format(aiSummaryGeneratedAt, 'MMM d, h:mm a')})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {aiSummaryExpanded && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  generateAiSummaryMutation.mutate();
                                }}
                                disabled={generateAiSummaryMutation.isPending}
                                className="h-7 px-2 text-purple-600 hover:text-purple-700 hover:bg-purple-100 dark:hover:bg-purple-900/50"
                                data-testid="button-refresh-ai-summary"
                              >
                                <RefreshCw className={`h-4 w-4 ${generateAiSummaryMutation.isPending ? 'animate-spin' : ''}`} />
                              </Button>
                            )}
                            {aiSummaryExpanded ? (
                              <ChevronDown className="h-4 w-4 text-purple-600" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-purple-600" />
                            )}
                          </div>
                        </div>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <CardContent className="pt-0 pb-4 px-4">
                          {!aiSummary && !generateAiSummaryMutation.isPending ? (
                            <div className="text-center py-6">
                              <Sparkles className="h-10 w-10 text-purple-300 mx-auto mb-3" />
                              <p className="text-sm text-muted-foreground mb-4">
                                Get AI-powered insights about your team's goal performance
                              </p>
                              <Button
                                onClick={() => generateAiSummaryMutation.mutate()}
                                disabled={generateAiSummaryMutation.isPending}
                                className="bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600"
                                data-testid="button-generate-ai-summary"
                              >
                                <Sparkles className="h-4 w-4 mr-2" />
                                Generate Summary
                              </Button>
                            </div>
                          ) : generateAiSummaryMutation.isPending ? (
                            <div className="text-center py-6">
                              <RefreshCw className="h-8 w-8 text-purple-400 mx-auto mb-3 animate-spin" />
                              <p className="text-sm text-muted-foreground">Analyzing your goals...</p>
                            </div>
                          ) : (
                            <div className="prose prose-sm dark:prose-invert max-w-none">
                              <div className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                                {aiSummary}
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </CollapsibleContent>
                    </Card>
                  </Collapsible>
                )}

                {/* Company-Level Goals Section */}
                {companyLevelGoals.length > 0 && (
                  <Collapsible open={companyGoalsExpanded} onOpenChange={setCompanyGoalsExpanded}>
                    <Card className="border border-indigo-200 dark:border-indigo-800 bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-indigo-950/30 dark:to-blue-950/30">
                      <CollapsibleTrigger asChild>
                        <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-indigo-100/50 dark:hover:bg-indigo-900/20 transition-colors" data-testid="button-toggle-company-goals">
                          <div className="flex items-center space-x-2">
                            <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                            <span className="text-sm font-medium text-indigo-700 dark:text-indigo-300">Company Goals</span>
                            <Badge variant="secondary" className="bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 text-xs">
                              {companyLevelGoals.length}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            {companyGoalsExpanded ? (
                              <ChevronDown className="h-4 w-4 text-indigo-600" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-indigo-600" />
                            )}
                          </div>
                        </div>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <CardContent className="pt-0 pb-4 px-4">
                          <div className="space-y-2">
                            {companyLevelGoals.map((goal) => {
                              const statusOption = getStatusOption(goal.status);
                              const assignee = allCompanyMembers?.find(m => m.id === goal.assigneeId);
                              const assigneeName = assignee?.name || `${assignee?.firstName || ''} ${assignee?.lastName || ''}`.trim() || 'Unassigned';
                              
                              return (
                                <div 
                                  key={goal.id}
                                  className="p-3 bg-white dark:bg-gray-800 rounded-lg border border-indigo-100 dark:border-indigo-800 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors cursor-pointer"
                                  onClick={() => setLocation(`/goals/${goal.id}`)}
                                  data-testid={`company-goal-${goal.id}`}
                                >
                                  {/* Mobile: Stacked layout, Desktop: Row layout */}
                                  <div className="flex items-start gap-3">
                                    {/* Priority Badge */}
                                    <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                      (goal as any).companyPriority === 1 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400' :
                                      (goal as any).companyPriority === 2 ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' :
                                      (goal as any).companyPriority === 3 ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-400' :
                                      'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-400'
                                    }`}>
                                      #{(goal as any).companyPriority || '?'}
                                    </div>
                                    
                                    {/* Goal Title and Description - Full width on mobile */}
                                    <div className="flex-1 min-w-0">
                                      <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                        {goal.title}
                                      </div>
                                      <EntityViewers viewers={goalViewersMap.get(`goal:${goal.id}`) ?? []} max={3} />
                                      {goal.description && (
                                        <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">
                                          {goal.description}
                                        </div>
                                      )}
                                      {/* Teams */}
                                      {(goal as any).teams && (goal as any).teams.length > 0 && (
                                        <div className="flex items-center gap-1 mt-1">
                                          {(goal as any).teams.slice(0, 3).map((team: any) => (
                                            <span key={team.id} className="text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-1.5 py-0.5 rounded">
                                              {team.name}
                                            </span>
                                          ))}
                                          {(goal as any).teams.length > 3 && (
                                            <span className="text-xs text-gray-400">+{(goal as any).teams.length - 3}</span>
                                          )}
                                        </div>
                                      )}
                                      
                                      {/* Mobile: Meta info below title */}
                                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                                        {/* Assignee Avatar */}
                                        <Avatar className="h-6 w-6 flex-shrink-0">
                                          {assignee?.profilePhoto ? (
                                            <AvatarImage src={assignee.profilePhoto} alt={assigneeName} />
                                          ) : null}
                                          <AvatarFallback className="text-xs bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">
                                            {assigneeName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                          </AvatarFallback>
                                        </Avatar>
                                        
                                        {/* Status Badge */}
                                        <Badge className={`${statusOption.color} text-white text-xs flex-shrink-0`}>
                                          {statusOption.label}
                                        </Badge>
                                        
                                        {/* Due Date */}
                                        {goal.dueDate && (
                                          <span className={`text-xs flex-shrink-0 ${
                                            new Date(goal.dueDate) < new Date() ? 'text-orange-500 font-medium' : 'text-gray-500 dark:text-gray-400'
                                          }`}>
                                            {format(new Date(goal.dueDate), 'MMM d')}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </CollapsibleContent>
                    </Card>
                  </Collapsible>
                )}

        {/* Calendar View */}
        {viewMode === "calendar" && (
          <GoalsCalendarView
            goals={filteredGoals as any}
            teamMembers={teamMembers}
            selectedTeamId={selectedTeamId}
            onGoalClick={(goalId) => setLocation(`/goals/${goalId}`)}
          />
        )}

        {/* List View */}
        {viewMode === "list" && (
          <>
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search goals..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
                data-testid="input-search-goals"
              />
            </div>

            {/* Quick Goal Creation - Collapsible */}
            {!showArchived && (
          <Collapsible open={quickGoalExpanded} onOpenChange={setQuickGoalExpanded}>
            <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/10 hover:bg-muted/20 transition-colors">
              <CollapsibleTrigger asChild>
                <div className="flex items-center justify-between p-4 cursor-pointer" data-testid="button-toggle-quick-goal">
                  <div className="flex items-center space-x-2 text-muted-foreground">
                    <Plus className="h-4 w-4" />
                    <span className="text-sm font-medium">Quick Goal</span>
                  </div>
                  {quickGoalExpanded ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent className="pt-0 pb-6 px-6">
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                      <div className="lg:col-span-2">
                        <Input
                          placeholder="Goal title..."
                          value={quickGoalTitle}
                          onChange={(e) => setQuickGoalTitle(e.target.value)}
                          data-testid="input-quick-goal-title"
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              handleCreateGoal();
                            }
                          }}
                        />
                      </div>
                      
                      <SearchableUserSelect
                        users={teamMembers ?? []}
                        value={defaultAssignee === "unassigned" ? null : defaultAssignee}
                        onChange={(id) => setQuickGoalAssignee(id ?? "unassigned")}
                        placeholder="Assignee"
                        data-testid="select-quick-goal-assignee"
                      />
                      
                      <Select value={quickGoalPriority} onValueChange={(val) => {
                          setQuickGoalPriority(val);
                          if (val !== "company") setQuickGoalCompanyPriority(null);
                        }}>
                        <SelectTrigger data-testid="select-quick-goal-priority">
                          <SelectValue placeholder="Priority" />
                        </SelectTrigger>
                        <SelectContent>
                          {priorityOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {quickGoalPriority === "company" && (
                        <Select 
                          value={quickGoalCompanyPriority?.toString() || ""} 
                          onValueChange={(val) => setQuickGoalCompanyPriority(val ? parseInt(val) : null)}
                        >
                          <SelectTrigger data-testid="select-quick-goal-company-priority" className="w-[100px]">
                            <SelectValue placeholder="Rank" />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: Math.max(allCompanyGoalsCount + 1, 5) }, (_, i) => i + 1).map((num) => (
                              <SelectItem key={num} value={num.toString()}>
                                <span className="flex items-center gap-1.5">
                                  <span className={`font-bold ${
                                    num === 1 ? 'text-amber-500' :
                                    num === 2 ? 'text-slate-400' :
                                    num === 3 ? 'text-orange-600' :
                                    'text-muted-foreground'
                                  }`}>#{num}</span>
                                  {num === 1 && <span className="text-xs text-muted-foreground">Top</span>}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      <div className="flex items-center space-x-2">
                        <Input
                          type="date"
                          value={quickGoalTargetDate}
                          onChange={(e) => setQuickGoalTargetDate(e.target.value)}
                          data-testid="input-quick-goal-target-date"
                          className="flex-1"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button 
                        onClick={handleCreateGoal}
                        disabled={createGoalMutation.isPending}
                        data-testid="button-create-goal"
                        className="min-w-24"
                      >
                        {createGoalMutation.isPending ? "Creating..." : "Create Goal"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}

        {/* Goals List */}
        <div className="space-y-4">
          {filteredGoals.length === 0 ? (
            <div className="text-center py-12">
              <Target className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-muted-foreground">
                {showArchived ? 'No archived goals' : 'No goals yet'}
              </h3>
              <p className="text-sm text-muted-foreground">
                {showArchived 
                  ? 'Completed goals will appear here after being archived.' 
                  : 'Create your first goal to start tracking team objectives.'
                }
              </p>
            </div>
          ) : groupByOwner && groupedGoals ? (
            // Grouped by owner view - ninety.io style
            <div className="space-y-4">
              {/* Company Goals Section */}
              {companyGoals.length > 0 && (
                <Card className="overflow-hidden border-l-4 border-l-indigo-500" data-testid="company-goals-section">
                  {/* Company Goals Header */}
                  <div 
                    className="flex items-center justify-between py-4 px-5 cursor-pointer hover:bg-muted/30 transition-colors border-b bg-indigo-50/50 dark:bg-indigo-950/20"
                    onClick={() => setCollapsedCompanySection(!collapsedCompanySection)}
                    data-testid="toggle-company-goals"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-lg text-indigo-700 dark:text-indigo-300">Company Goals</span>
                        <span className="text-indigo-600 dark:text-indigo-400 font-medium">{companyGoals.length}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-indigo-500" />
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0"
                        data-testid="button-toggle-company-goals"
                      >
                        {collapsedCompanySection ? (
                          <ChevronRight className="h-5 w-5 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                  </div>
                  
                  {/* Company Goals Content */}
                  {!collapsedCompanySection && (
                    <div className="px-5 py-2">
                      {/* Table Header */}
                      <div className="grid grid-cols-7 sm:grid-cols-12 gap-1 sm:gap-2 py-2 text-xs font-medium text-muted-foreground border-b mb-1">
                        <div className="col-span-1 text-center">#</div>
                        <div className="col-span-2 sm:col-span-2">Title</div>
                        <div className="col-span-1">Status</div>
                        <div className="col-span-1">Milestones</div>
                        <div className="col-span-1 hidden sm:block">Owner</div>
                        <div className="col-span-1 sm:col-span-5 hidden sm:block">Latest Update</div>
                        <div className="col-span-1 text-right">Due</div>
                      </div>
                      
                      {/* Company Goals rows */}
                      <div className="divide-y">
                        {companyGoals.map((goal) => {
                          const isGoalExpanded = expandedGoals[goal.id] || false;
                          const completedMilestones = goal.milestones?.filter(m => m.completed).length || 0;
                          const totalMilestones = goal.milestones?.length || 0;
                          const milestoneProgress = totalMilestones > 0 ? (completedMilestones / totalMilestones) * 100 : 0;
                          
                          return (
                            <div key={goal.id} data-testid={`company-goal-container-${goal.id}`}>
                              {/* Goal Row */}
                              <div 
                                className="grid grid-cols-7 sm:grid-cols-12 gap-1 sm:gap-2 py-3 items-center hover:bg-muted/20 transition-colors cursor-pointer group"
                                data-testid={`goal-row-${goal.id}`}
                              >
                                {/* Priority Badge + Expand Toggle */}
                                <div className="col-span-1 flex items-center justify-center gap-0.5 sm:gap-1">
                                  {(goal as any).companyPriority ? (
                                    <div 
                                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-xs ${
                                        (goal as any).companyPriority === 1 
                                          ? 'bg-amber-500 text-white ring-2 ring-amber-300' 
                                          : (goal as any).companyPriority === 2 
                                            ? 'bg-slate-400 text-white ring-2 ring-slate-300' 
                                            : (goal as any).companyPriority === 3 
                                              ? 'bg-orange-600 text-white ring-2 ring-orange-400'
                                              : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                      }`}
                                      title={`Priority #${(goal as any).companyPriority}`}
                                      data-testid={`priority-badge-${goal.id}`}
                                    >
                                      {(goal as any).companyPriority}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground w-5 sm:w-6 text-center">-</span>
                                  )}
                                  {totalMilestones > 0 && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleGoalExpand(goal.id);
                                      }}
                                      className="p-0.5 hover:bg-muted rounded"
                                      data-testid={`expand-goal-${goal.id}`}
                                    >
                                      {isGoalExpanded ? (
                                        <ChevronDown className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
                                      ) : (
                                        <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
                                      )}
                                    </button>
                                  )}
                                </div>
                                
                                {/* Title with Owner Avatar */}
                                <div 
                                  className="col-span-2 flex items-start gap-2"
                                  onClick={() => setLocation(`/goals/${goal.id}`)}
                                >
                                  {goal.assigneeId && (
                                    <Avatar className="h-6 w-6 flex-shrink-0 mt-0.5">
                                      {getAssigneePhotoUrl(goal.assigneeId) && (
                                        <AvatarImage src={getAssigneePhotoUrl(goal.assigneeId)} alt={getAssigneeName(goal.assigneeId)} />
                                      )}
                                      <AvatarFallback className="text-[10px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">
                                        {getAssigneeName(goal.assigneeId)?.substring(0, 2).toUpperCase() || '?'}
                                      </AvatarFallback>
                                    </Avatar>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <span className={`text-sm group-hover:text-cyan-600 transition-colors line-clamp-2
                                      ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}
                                    >
                                      {goal.title}
                                    </span>
                                    <EntityViewers viewers={goalViewersMap.get(`goal:${goal.id}`) ?? []} max={3} />
                                    {(goal as GoalWithMilestones).parentGoal && (
                                      <div className="flex items-center gap-1 mt-0.5">
                                        <Flag className="h-3 w-3 text-blue-500" />
                                        <span className="text-[10px] text-blue-600 dark:text-blue-400 truncate max-w-[150px]" title={(goal as GoalWithMilestones).parentGoal?.title}>
                                          {(goal as GoalWithMilestones).parentGoal?.title}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Inline Status Selector - visible on all devices */}
                                <div className="col-span-1" onClick={(e) => e.stopPropagation()}>
                                  {(() => {
                                    const currentStatus = statusOptions.find(s => s.value === (goal.status || 'on_track'));
                                    return (
                                      <Select
                                        value={goal.status || 'on_track'}
                                        onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                      >
                                        <SelectTrigger 
                                          className={`h-6 w-full text-xs font-medium border-0 px-1 ${
                                            goal.status === 'completed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                                            goal.status === 'off_track' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                                            goal.status === 'failed' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' :
                                            goal.status === 'cancelled' ? 'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400' :
                                            'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400'
                                          }`}
                                          data-testid={`status-select-${goal.id}`}
                                        >
                                          <div className="flex items-center gap-1 truncate">
                                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${currentStatus?.color || 'bg-cyan-500'}`} />
                                          </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                          {statusOptions.map(status => (
                                            <SelectItem key={status.value} value={status.value}>
                                              <div className="flex items-center gap-2">
                                                <div className={`w-2 h-2 rounded-full ${status.color}`} />
                                                <span>{status.label}</span>
                                              </div>
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    );
                                  })()}
                                </div>
                                
                                {/* Milestone Progress */}
                                <div className="col-span-1 flex items-center gap-1">
                                  {totalMilestones > 0 ? (
                                    <>
                                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden max-w-8">
                                        <div 
                                          className="h-full bg-orange-500 transition-all duration-300"
                                          style={{ width: `${milestoneProgress}%` }}
                                        />
                                      </div>
                                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                        {completedMilestones}/{totalMilestones}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">-</span>
                                  )}
                                </div>
                                
                                {/* Owner - Larger Avatar with Photo - hidden on mobile */}
                                <div className="col-span-1 hidden sm:flex items-center justify-center">
                                  <Avatar className="h-8 w-8">
                                    {getAssigneePhotoUrl(goal.assigneeId || '') && (
                                      <AvatarImage src={getAssigneePhotoUrl(goal.assigneeId || '')} alt={getAssigneeName(goal.assigneeId || '')} />
                                    )}
                                    <AvatarFallback className="text-xs font-medium">
                                      {goal.assigneeId ? getAssigneeName(goal.assigneeId).substring(0, 2).toUpperCase() : <UserIcon className="h-4 w-4" />}
                                    </AvatarFallback>
                                  </Avatar>
                                </div>
                                
                                {/* Latest Update - hidden on mobile */}
                                <div className="col-span-5 hidden sm:block" onClick={() => setLocation(`/goals/${goal.id}`)}>
                                  {(() => {
                                    const latestUpdate = (goal as any).latestUpdate;
                                    if (!latestUpdate) {
                                      return (
                                        <span className="text-xs text-red-600 dark:text-red-400 italic">
                                          No updates yet
                                        </span>
                                      );
                                    }
                                    const daysSinceUpdate = differenceInDays(new Date(), new Date(latestUpdate.createdAt));
                                    const isOverdue = daysSinceUpdate >= 7;
                                    return (
                                      <TooltipProvider>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <div className={`text-xs cursor-pointer ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                                              <p className="line-clamp-2">{latestUpdate.content}</p>
                                              <span className={`text-[10px] ${isOverdue ? 'text-red-500 font-medium' : 'opacity-70'}`}>
                                                {isOverdue ? `⚠ ${daysSinceUpdate} days ago` : `${daysSinceUpdate}d ago`}
                                              </span>
                                            </div>
                                          </TooltipTrigger>
                                          <TooltipContent side="bottom" className="max-w-xs">
                                            <p className="text-sm whitespace-pre-wrap">{latestUpdate.content}</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      </TooltipProvider>
                                    );
                                  })()}
                                </div>
                                
                                {/* Due date with inline calendar picker */}
                                <div className="col-span-1 text-right" onClick={(e) => e.stopPropagation()}>
                                  <InlineDatePicker 
                                    goalId={goal.id}
                                    dueDate={goal.dueDate}
                                    onDateChange={(date) => {
                                      updateGoalTargetDateMutation.mutate({ 
                                        goalId: goal.id, 
                                        dueDate: date ? format(date, 'yyyy-MM-dd') : null 
                                      });
                                    }}
                                  />
                                </div>
                              </div>
                              
                              {/* Expanded Milestones - Horizontal Timeline */}
                              {isGoalExpanded && goal.milestones && goal.milestones.length > 0 && (
                                <div className="mt-2 mb-4 mx-2 p-4 bg-muted/30 rounded-lg border" data-testid={`milestones-${goal.id}`}>
                                  {/* Header */}
                                  <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                      <Target className="h-4 w-4 text-emerald-500" />
                                      <span className="text-sm font-semibold">Milestones Progress</span>
                                    </div>
                                    <button 
                                      onClick={() => setLocation(`/goals/${goal.id}`)}
                                      className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Add Milestone
                                    </button>
                                  </div>
                                  
                                  {/* Progress Summary */}
                                  <div className="flex items-center justify-between mb-5 text-sm">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                        {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                                      </span>
                                      <span className="text-muted-foreground">
                                        ({Math.round((goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100)}% progress)
                                      </span>
                                    </div>
                                    <span className="text-muted-foreground">
                                      {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
                                    </span>
                                  </div>
                                  
                                  {/* Horizontal Timeline */}
                                  <div 
                                    className="overflow-x-auto pb-2 -mx-4 px-4"
                                    style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', overscrollBehaviorX: 'contain' }}
                                  >
                                    <div className="flex items-start gap-1 min-w-max" style={{ touchAction: 'pan-x' }}>
                                      {goal.milestones.slice().sort((a, b) => {
                                        if (!a.dueDate && !b.dueDate) return 0;
                                        if (!a.dueDate) return 1;
                                        if (!b.dueDate) return -1;
                                        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                                      }).map((milestone, index, arr) => (
                                        <div key={milestone.id} className="flex items-start" data-testid={`milestone-row-${milestone.id}`}>
                                          {/* Milestone Column */}
                                          <div className="flex flex-col items-center w-28">
                                            {/* Circle Button */}
                                            <button
                                              onClick={() => toggleMilestoneMutation.mutate({ 
                                                milestoneId: milestone.id, 
                                                completed: !milestone.completed 
                                              })}
                                              className="group relative z-10 transition-transform hover:scale-110"
                                              data-testid={`milestone-toggle-${milestone.id}`}
                                            >
                                              <div className={`
                                                w-12 h-12 rounded-full border-3 flex items-center justify-center transition-all duration-300
                                                ${milestone.completed 
                                                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg' 
                                                  : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-500 text-gray-400 group-hover:border-emerald-400 group-hover:text-emerald-400'
                                                }
                                              `}>
                                                {milestone.completed ? (
                                                  <CheckCircle2 className="h-6 w-6" />
                                                ) : (
                                                  <Circle className="h-5 w-5" />
                                                )}
                                              </div>
                                            </button>
                                            
                                            {/* Milestone Title */}
                                            <div className="mt-3 text-center w-full px-1">
                                              <div className={`text-xs font-medium leading-tight line-clamp-2 ${
                                                milestone.completed 
                                                  ? 'text-emerald-700 dark:text-emerald-300' 
                                                  : 'text-foreground'
                                              }`} title={milestone.title}>
                                                {milestone.title}
                                              </div>
                                            </div>
                                            
                                            {/* Due Date */}
                                            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                                              <Calendar className="h-3 w-3" />
                                              <span className={milestone.dueDate && new Date(milestone.dueDate) < new Date() && !milestone.completed ? 'text-orange-500 font-medium' : ''}>
                                                {milestone.dueDate ? format(new Date(milestone.dueDate), 'MMM d') : 'Add due date'}
                                              </span>
                                            </div>
                                            
                                            {/* Assignee */}
                                            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                              {milestone.assigneeId ? (
                                                <>
                                                  <Avatar className="h-4 w-4">
                                                    {getAssigneePhotoUrl(milestone.assigneeId) && (
                                                      <AvatarImage src={getAssigneePhotoUrl(milestone.assigneeId)} alt="" />
                                                    )}
                                                    <AvatarFallback className="text-[8px]">
                                                      {getAssigneeName(milestone.assigneeId).substring(0, 2).toUpperCase()}
                                                    </AvatarFallback>
                                                  </Avatar>
                                                  <span className="truncate max-w-16">{getAssigneeName(milestone.assigneeId).split(' ')[0]}</span>
                                                </>
                                              ) : (
                                                <>
                                                  <div className="h-4 w-4 rounded-full bg-muted flex items-center justify-center">
                                                    <span className="text-[8px]">?</span>
                                                  </div>
                                                  <span>Unassigned</span>
                                                </>
                                              )}
                                            </div>
                                          </div>
                                          
                                          {/* Connector Line */}
                                          {index < arr.length - 1 && (
                                            <div className="flex items-center h-12 -mx-1">
                                              <div className="w-6 h-1 relative">
                                                <div className="absolute inset-0 bg-gray-200 dark:bg-gray-600 rounded-full"></div>
                                                <div 
                                                  className={`absolute inset-0 rounded-full transition-all duration-500 ${
                                                    milestone.completed 
                                                      ? 'bg-gradient-to-r from-emerald-400 to-teal-400' 
                                                      : ''
                                                  }`}
                                                  style={{ width: milestone.completed ? '100%' : '0%' }}
                                                ></div>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Owner-grouped Goals */}
              {groupedGoals.map((group) => {
                const isCollapsed = collapsedOwners[group.owner.id] || false;
                
                return (
                  <Card key={group.owner.id} className="overflow-hidden" data-testid={`owner-section-${group.owner.id}`}>
                    {/* Owner Section Header */}
                    <div 
                      className="flex items-center justify-between py-4 px-5 cursor-pointer hover:bg-muted/30 transition-colors border-b"
                      onClick={() => toggleOwnerCollapse(group.owner.id)}
                      data-testid={`toggle-owner-${group.owner.id}`}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border-2 border-muted">
                          {(group.owner.profilePhoto || getAssigneePhotoUrl(group.owner.id)) && (
                            <AvatarImage 
                              src={group.owner.profilePhoto || getAssigneePhotoUrl(group.owner.id)} 
                              alt={group.owner.name}
                            />
                          )}
                          <AvatarFallback className="bg-muted text-muted-foreground font-semibold">
                            {group.owner.id === 'unassigned' ? (
                              <UserIcon className="h-5 w-5" />
                            ) : (
                              group.owner.name.substring(0, 2).toUpperCase()
                            )}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-lg">{group.owner.name}</span>
                          <span className="text-muted-foreground font-medium">{group.goals.length}</span>
                          {(() => {
                            const overdueCount = group.goals.filter(
                              (g) => g.dueDate && new Date(g.dueDate) < new Date() && g.status !== "completed" && g.status !== "cancelled"
                            ).length;
                            const offTrackCount = group.goals.filter(
                              (g) => g.status === "off_track"
                            ).length;
                            return (
                              <>
                                {overdueCount > 0 && (
                                  <Badge variant="destructive" className="text-xs">
                                    {overdueCount} overdue
                                  </Badge>
                                )}
                                {offTrackCount > 0 && (
                                  <Badge className="text-xs bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800 hover:bg-amber-100">
                                    {offTrackCount} off track
                                  </Badge>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0"
                          data-testid={`button-toggle-owner-${group.owner.id}`}
                        >
                          {isCollapsed ? (
                            <ChevronRight className="h-5 w-5 text-muted-foreground" />
                          ) : (
                            <ChevronDown className="h-5 w-5 text-muted-foreground" />
                          )}
                        </Button>
                      </div>
                    </div>
                    
                    {/* Collapsible Content */}
                    {!isCollapsed && (
                      <div className="px-5 py-2">
                        {/* Table Header */}
                        {group.goals.length > 0 && (
                          <div className="grid grid-cols-7 sm:grid-cols-12 gap-1 sm:gap-2 py-2 text-xs font-medium text-muted-foreground border-b mb-1">
                            <div className="col-span-1"></div>
                            <div className="col-span-2 sm:col-span-3">Title</div>
                            <div className="col-span-1 sm:col-span-2">Status</div>
                            <div className="col-span-1 sm:col-span-2">Milestones</div>
                            <div className="col-span-1 sm:col-span-2 hidden sm:block">Latest Update</div>
                            <div className="col-span-1 sm:col-span-2 text-right">Due by</div>
                          </div>
                        )}
                        
                        {/* Goals rows */}
                        {group.goals.length > 0 ? (
                          <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={(event: DragEndEvent) => {
                              const { active, over } = event;
                              if (over && active.id !== over.id) {
                                const oldIndex = group.goals.findIndex((g) => g.id === active.id);
                                const newIndex = group.goals.findIndex((g) => g.id === over.id);
                                const newOrder = arrayMove(group.goals, oldIndex, newIndex);
                                reorderGoalsMutation.mutate({
                                  ownerId: group.owner.id,
                                  goalIds: newOrder.map((g) => g.id),
                                });
                              }
                            }}
                          >
                            <SortableContext
                              items={group.goals.map((g) => g.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              <div className="divide-y">
                                {group.goals.map((goal, goalIndex) => {
                                  const isGoalExpanded = expandedGoals[goal.id] || false;
                                  const completedMilestones = goal.milestones?.filter(m => m.completed).length || 0;
                                  const totalMilestones = goal.milestones?.length || 0;
                                  const milestoneProgress = totalMilestones > 0 ? (completedMilestones / totalMilestones) * 100 : 0;
                                  const hasFilters = searchQuery || statusFilter !== "all";
                                  
                                  return (
                                    <SortableGoalRow key={goal.id} id={goal.id} isDragDisabled={hasFilters}>
                                      <div data-testid={`goal-container-${goal.id}`}>
                                        {/* Goal Row */}
                                        <div 
                                          className="grid grid-cols-7 sm:grid-cols-12 gap-1 sm:gap-2 py-3 items-center hover:bg-muted/20 transition-colors cursor-pointer group"
                                          data-testid={`goal-row-${goal.id}`}
                                        >
                                          {/* Priority Badge + Expand Toggle */}
                                          <div className="col-span-1 flex items-center justify-center gap-0.5 sm:gap-1">
                                            {!hasFilters && goalIndex < 3 && (
                                              <span className={`text-[10px] sm:text-xs font-bold ${
                                                goalIndex === 0 ? 'text-amber-500' :
                                                goalIndex === 1 ? 'text-slate-400' :
                                                'text-orange-600'
                                              }`}>
                                                #{goalIndex + 1}
                                              </span>
                                            )}
                                            {totalMilestones > 0 && (
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  toggleGoalExpand(goal.id);
                                                }}
                                                className="p-0.5 hover:bg-muted rounded"
                                                data-testid={`expand-goal-${goal.id}`}
                                              >
                                                {isGoalExpanded ? (
                                                  <ChevronDown className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
                                                ) : (
                                                  <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
                                                )}
                                              </button>
                                            )}
                                          </div>
                                    
                                          {/* Title */}
                                          <div 
                                            className="col-span-2 sm:col-span-3"
                                            onClick={() => setLocation(`/goals/${goal.id}`)}
                                          >
                                            <span className={`text-xs sm:text-sm group-hover:text-cyan-600 transition-colors line-clamp-2
                                              ${goal.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}
                                            >
                                              {goal.title}
                                            </span>
                                            <EntityViewers viewers={goalViewersMap.get(`goal:${goal.id}`) ?? []} max={3} />
                                          </div>
                                    
                                          {/* Inline Status Selector - visible on all devices */}
                                          <div className="col-span-1 sm:col-span-2" onClick={(e) => e.stopPropagation()}>
                                            {(() => {
                                              const currentStatus = statusOptions.find(s => s.value === (goal.status || 'on_track'));
                                              return (
                                                <Select
                                                  value={goal.status || 'on_track'}
                                                  onValueChange={(value) => updateGoalStatusMutation.mutate({ goalId: goal.id, status: value })}
                                                >
                                                  <SelectTrigger 
                                                    className={`h-6 sm:h-7 w-full text-xs font-medium border-0 px-1 sm:px-2 ${
                                                      goal.status === 'completed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                                                      goal.status === 'off_track' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                                                      goal.status === 'failed' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' :
                                                      goal.status === 'cancelled' ? 'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400' :
                                                      'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400'
                                                    }`}
                                                    data-testid={`status-select-${goal.id}`}
                                                  >
                                                    <div className="flex items-center gap-1 truncate">
                                                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${currentStatus?.color || 'bg-cyan-500'}`} />
                                                      <span className="hidden sm:inline truncate">{currentStatus?.label}</span>
                                                    </div>
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {statusOptions.map(status => (
                                                      <SelectItem key={status.value} value={status.value}>
                                                        <div className="flex items-center gap-2">
                                                          <div className={`w-2 h-2 rounded-full ${status.color}`} />
                                                          <span>{status.label}</span>
                                                        </div>
                                                      </SelectItem>
                                                    ))}
                                                  </SelectContent>
                                                </Select>
                                              );
                                            })()}
                                          </div>
                                    
                                          {/* Milestone Progress */}
                                          <div className="col-span-1 sm:col-span-2 flex items-center gap-1 sm:gap-2">
                                            {totalMilestones > 0 ? (
                                              <>
                                                <div className="flex-1 h-1.5 sm:h-2 bg-muted rounded-full overflow-hidden max-w-8 sm:max-w-16">
                                                  <div 
                                                    className="h-full bg-orange-500 transition-all duration-300"
                                                    style={{ width: `${milestoneProgress}%` }}
                                                  />
                                                </div>
                                                <span className="text-[10px] sm:text-xs text-muted-foreground whitespace-nowrap">
                                                  {completedMilestones}/{totalMilestones}
                                                </span>
                                              </>
                                            ) : (
                                              <span className="text-[10px] sm:text-xs text-muted-foreground">-</span>
                                            )}
                                          </div>
                                    
                                          {/* Latest Update - hidden on mobile */}
                                          <div className="col-span-2 hidden sm:block" onClick={() => setLocation(`/goals/${goal.id}`)}>
                                            {(() => {
                                              const latestUpdate = (goal as any).latestUpdate;
                                              if (!latestUpdate) {
                                                return (
                                                  <span className="text-xs text-red-600 dark:text-red-400 italic">
                                                    No updates yet
                                                  </span>
                                                );
                                              }
                                              const updateDate = new Date(latestUpdate.createdAt);
                                              const now = new Date();
                                              const diffDays = Math.floor((now.getTime() - updateDate.getTime()) / (1000 * 60 * 60 * 24));
                                              const isRecent = diffDays <= 7;
                                              
                                              return (
                                                <TooltipProvider>
                                                  <Tooltip>
                                                    <TooltipTrigger asChild>
                                                      <div className="flex flex-col gap-0.5 cursor-pointer">
                                                        <span className={`text-xs whitespace-pre-wrap break-words ${isRecent ? 'text-foreground' : 'text-muted-foreground'}`}>
                                                          {latestUpdate.content || 'Update'}
                                                        </span>
                                                        <span className="text-[10px] text-muted-foreground">
                                                          {format(updateDate, 'MMM d')}
                                                        </span>
                                                      </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="bottom" className="max-w-xs">
                                                      <p className="text-sm whitespace-pre-wrap">{latestUpdate.content}</p>
                                                    </TooltipContent>
                                                  </Tooltip>
                                                </TooltipProvider>
                                              );
                                            })()}
                                          </div>
                                    
                                          {/* Due date with inline calendar picker */}
                                          <div className="col-span-1 sm:col-span-2 text-right" onClick={(e) => e.stopPropagation()}>
                                            <InlineDatePicker 
                                              goalId={goal.id}
                                              dueDate={goal.dueDate}
                                              onDateChange={(date) => {
                                                updateGoalTargetDateMutation.mutate({ 
                                                  goalId: goal.id, 
                                                  dueDate: date ? format(date, 'yyyy-MM-dd') : null 
                                                });
                                              }}
                                            />
                                          </div>
                                        </div>
                                  
                                        {/* Expanded Milestones - Horizontal Timeline */}
                                        {isGoalExpanded && goal.milestones && goal.milestones.length > 0 && (
                                          <div className="mt-2 mb-4 mx-2 p-4 bg-muted/30 rounded-lg border" style={{ touchAction: 'pan-x pan-y' }} data-testid={`milestones-${goal.id}`}>
                                            {/* Header */}
                                            <div className="flex items-center justify-between mb-4">
                                              <div className="flex items-center gap-2">
                                                <Target className="h-4 w-4 text-emerald-500" />
                                                <span className="text-sm font-semibold">Milestones Progress</span>
                                              </div>
                                              <button 
                                                onClick={() => setLocation(`/goals/${goal.id}`)}
                                                className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
                                              >
                                                <Plus className="h-3 w-3" />
                                                Add Milestone
                                              </button>
                                            </div>
                                            
                                            {/* Progress Summary */}
                                            <div className="flex items-center justify-between mb-5 text-sm">
                                              <div className="flex items-center gap-2">
                                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                  {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                                                </span>
                                                <span className="text-muted-foreground">
                                                  ({Math.round((goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100)}% progress)
                                                </span>
                                              </div>
                                              <span className="text-muted-foreground">
                                                {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
                                              </span>
                                            </div>
                                            
                                            {/* Horizontal Timeline */}
                                            <div 
                                              className="overflow-x-auto pb-2 -mx-4 px-4"
                                              style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', overscrollBehaviorX: 'contain' }}
                                            >
                                              <div className="flex items-start gap-1 min-w-max" style={{ touchAction: 'pan-x' }}>
                                                {goal.milestones.slice().sort((a, b) => {
                                                  if (!a.dueDate && !b.dueDate) return 0;
                                                  if (!a.dueDate) return 1;
                                                  if (!b.dueDate) return -1;
                                                  return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                                                }).map((milestone, index, arr) => (
                                                  <div key={milestone.id} className="flex items-start" data-testid={`milestone-row-${milestone.id}`}>
                                                    {/* Milestone Column */}
                                                    <div className="flex flex-col items-center w-28">
                                                      {/* Circle Button */}
                                                      <button
                                                        onClick={() => toggleMilestoneMutation.mutate({ 
                                                          milestoneId: milestone.id, 
                                                          completed: !milestone.completed 
                                                        })}
                                                        className="group relative z-10 transition-transform hover:scale-110"
                                                        data-testid={`milestone-toggle-${milestone.id}`}
                                                      >
                                                        <div className={`
                                                          w-12 h-12 rounded-full border-3 flex items-center justify-center transition-all duration-300
                                                          ${milestone.completed 
                                                            ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg' 
                                                            : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-500 text-gray-400 group-hover:border-emerald-400 group-hover:text-emerald-400'
                                                          }
                                                        `}>
                                                          {milestone.completed ? (
                                                            <CheckCircle2 className="h-6 w-6" />
                                                          ) : (
                                                            <Circle className="h-5 w-5" />
                                                          )}
                                                        </div>
                                                      </button>
                                                      
                                                      {/* Milestone Title */}
                                                      <div className="mt-3 text-center w-full px-1">
                                                        <div className={`text-xs font-medium leading-tight line-clamp-2 ${
                                                          milestone.completed 
                                                            ? 'text-emerald-700 dark:text-emerald-300' 
                                                            : 'text-foreground'
                                                        }`} title={milestone.title}>
                                                          {milestone.title}
                                                        </div>
                                                      </div>
                                                      
                                                      {/* Due Date */}
                                                      <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                                                        <Calendar className="h-3 w-3" />
                                                        <span className={milestone.dueDate && new Date(milestone.dueDate) < new Date() && !milestone.completed ? 'text-orange-500 font-medium' : ''}>
                                                          {milestone.dueDate ? format(new Date(milestone.dueDate), 'MMM d') : 'Add due date'}
                                                        </span>
                                                      </div>
                                                      
                                                      {/* Assignee */}
                                                      <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                                        {milestone.assigneeId ? (
                                                          <>
                                                            <Avatar className="h-4 w-4">
                                                              {getAssigneePhotoUrl(milestone.assigneeId) && (
                                                                <AvatarImage src={getAssigneePhotoUrl(milestone.assigneeId)} alt="" />
                                                              )}
                                                              <AvatarFallback className="text-[8px]">
                                                                {getAssigneeName(milestone.assigneeId).substring(0, 2).toUpperCase()}
                                                              </AvatarFallback>
                                                            </Avatar>
                                                            <span className="truncate max-w-16">{getAssigneeName(milestone.assigneeId).split(' ')[0]}</span>
                                                          </>
                                                        ) : (
                                                          <>
                                                            <div className="h-4 w-4 rounded-full bg-muted flex items-center justify-center">
                                                              <span className="text-[8px]">?</span>
                                                            </div>
                                                            <span>Unassigned</span>
                                                          </>
                                                        )}
                                                      </div>
                                                    </div>
                                                    
                                                    {/* Connector Line */}
                                                    {index < arr.length - 1 && (
                                                      <div className="flex items-center h-12 -mx-1">
                                                        <div className="w-6 h-1 relative">
                                                          <div className="absolute inset-0 bg-gray-200 dark:bg-gray-600 rounded-full"></div>
                                                          <div 
                                                            className={`absolute inset-0 rounded-full transition-all duration-500 ${
                                                              milestone.completed 
                                                                ? 'bg-gradient-to-r from-emerald-400 to-teal-400' 
                                                                : ''
                                                            }`}
                                                            style={{ width: milestone.completed ? '100%' : '0%' }}
                                                          ></div>
                                                        </div>
                                                      </div>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </SortableGoalRow>
                                  );
                                })}
                              </div>
                            </SortableContext>
                          </DndContext>
                        ) : (
                          <p className="text-sm text-muted-foreground py-4 text-center">
                            {group.owner.name} has no goals for the selected filters.
                          </p>
                        )}
                        
                        {/* Add Goal inline form or link */}
                        {!showArchived && (
                          <div className="pt-3 pb-2">
                            {addingGoalForOwner === group.owner.id ? (
                              <div className="flex items-center gap-2">
                                <Input
                                  placeholder="Enter goal title..."
                                  value={getInlineGoalTitle(group.owner.id)}
                                  onChange={(e) => setInlineGoalTitle(group.owner.id, e.target.value)}
                                  onKeyPress={(e) => {
                                    if (e.key === 'Enter') {
                                      createInlineGoal(group.owner.id);
                                    }
                                  }}
                                  className="flex-1 h-9"
                                  autoFocus
                                  data-testid={`input-inline-goal-${group.owner.id}`}
                                />
                                <Button
                                  size="sm"
                                  onClick={() => createInlineGoal(group.owner.id)}
                                  disabled={inlineCreateGoalMutation.isPending}
                                  data-testid={`button-save-inline-goal-${group.owner.id}`}
                                >
                                  {inlineCreateGoalMutation.isPending ? 'Adding...' : 'Add'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setAddingGoalForOwner(null);
                                    setInlineGoalTitle(group.owner.id, "");
                                  }}
                                  data-testid={`button-cancel-inline-goal-${group.owner.id}`}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setAddingGoalForOwner(group.owner.id)}
                                className="text-sm text-orange-500 hover:text-orange-600 font-medium flex items-center gap-1"
                                data-testid={`button-add-goal-${group.owner.id}`}
                              >
                                <Plus className="h-4 w-4" />
                                Add Goal
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            // Flat list view
            filteredGoals.slice(0, displayLimit).map((goal) => {
              const statusOption = getStatusOption(goal.status || "on_track");
              const priorityOption = getPriorityOption((goal as any).priority || "personal");
              
              return (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  statusOption={statusOption}
                  priorityOption={priorityOption}
                  showArchived={showArchived}
                  selectedTeamId={selectedTeamId}
                  teamMembers={teamMembers}
                  getAssigneeName={getAssigneeName}
                  getAssigneePhotoUrl={getAssigneePhotoUrl}
                  setLocation={setLocation}
                  handleDeleteClick={handleDeleteClick}
                  updateGoalStatusMutation={updateGoalStatusMutation}
                  updateGoalAssigneeMutation={updateGoalAssigneeMutation}
                  updateGoalTargetDateMutation={updateGoalTargetDateMutation}
                  updateGoalPriorityMutation={updateGoalPriorityMutation}
                  toggleMilestoneMutation={toggleMilestoneMutation}
                  statusOptions={statusOptions}
                  priorityOptions={priorityOptions}
                  viewers={goalViewersMap.get(`goal:${goal.id}`) ?? []}
                />
              );
            })
          )}
          {!groupByOwner && filteredGoals.length > displayLimit && (
            <div className="flex justify-center py-4">
              <Button
                variant="outline"
                onClick={() => setDisplayLimit(prev => prev + GOALS_PER_PAGE)}
                className="w-full max-w-md"
              >
                Load More ({filteredGoals.length - displayLimit} remaining)
              </Button>
            </div>
          )}
                </div>
          </>
        )}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Target className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
                  <p className="text-muted-foreground">Choose a team from the sidebar to manage goals</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
      
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={() => setShowNewItemDialog(false)}
        selectedTeamId={selectedTeamId}
        onSuccess={(type, item) => {
          toast({
            title: "Success",
            description: `${type.charAt(0).toUpperCase() + type.slice(1)} created successfully!`,
          });
          // Invalidate relevant queries to refresh data
          queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId] });
        }}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Goal?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{goalToDelete?.title}"? This action cannot be undone.
              {goalToDelete?.milestones && goalToDelete.milestones.length > 0 && (
                <span className="block mt-2 font-medium text-amber-600 dark:text-amber-400">
                  This goal has {goalToDelete.milestones.length} milestone{goalToDelete.milestones.length > 1 ? 's' : ''} that will also be deleted.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-goal">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteGoalMutation.isPending}
              data-testid="button-confirm-delete-goal"
            >
              {deleteGoalMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Goal Templates Dialog */}
      <Dialog open={templatesDialogOpen} onOpenChange={(open) => {
        setTemplatesDialogOpen(open);
        if (!open) resetTemplateForm();
      }}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-cyan-500" />
              Goal Templates
            </DialogTitle>
            <DialogDescription>
              Create reusable templates for common goals. Apply templates when creating new goals to save time.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Template Form */}
            <div className="border rounded-lg p-4 bg-muted/30">
              <h3 className="font-medium mb-3 flex items-center gap-2">
                {editingTemplate ? (
                  <>
                    <Edit className="h-4 w-4" />
                    Edit Template
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create New Template
                  </>
                )}
              </h3>
              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="template-name">Template Name *</Label>
                    <Input
                      id="template-name"
                      value={newTemplateName}
                      onChange={(e) => setNewTemplateName(e.target.value)}
                      placeholder="e.g., Quarterly Revenue Target"
                      data-testid="input-template-name"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="template-team">Team *</Label>
                    <Select value={newTemplateTeamId} onValueChange={setNewTemplateTeamId}>
                      <SelectTrigger id="template-team" data-testid="select-template-team">
                        <SelectValue placeholder="Select a team..." />
                      </SelectTrigger>
                      <SelectContent>
                        {teamsLoading ? (
                          <SelectItem value="loading" disabled>Loading teams...</SelectItem>
                        ) : teams && teams.filter(t => t.id !== "ALL").length > 0 ? (
                          teams.filter(t => t.id !== "ALL").map((team) => (
                            <SelectItem key={team.id} value={team.id} data-testid={`option-template-team-${team.id}`}>
                              {team.name}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="no-teams" disabled>No teams available</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="template-description">Description</Label>
                  <Textarea
                    id="template-description"
                    value={newTemplateDescription}
                    onChange={(e) => setNewTemplateDescription(e.target.value)}
                    placeholder="Brief description of this goal template..."
                    rows={2}
                    data-testid="input-template-description"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="template-category">Category</Label>
                    <Select value={newTemplateCategory} onValueChange={setNewTemplateCategory}>
                      <SelectTrigger id="template-category" data-testid="select-template-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">General</SelectItem>
                        <SelectItem value="sales">Sales</SelectItem>
                        <SelectItem value="marketing">Marketing</SelectItem>
                        <SelectItem value="operations">Operations</SelectItem>
                        <SelectItem value="hr">HR</SelectItem>
                        <SelectItem value="finance">Finance</SelectItem>
                        <SelectItem value="product">Product</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="template-priority">Default Priority</Label>
                    <Select value={newTemplatePriority} onValueChange={setNewTemplatePriority}>
                      <SelectTrigger id="template-priority" data-testid="select-template-priority">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {priorityOptions.map(option => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="template-duration">Duration (days)</Label>
                    <Input
                      id="template-duration"
                      type="number"
                      value={newTemplateDuration}
                      onChange={(e) => setNewTemplateDuration(e.target.value)}
                      placeholder="e.g., 90"
                      data-testid="input-template-duration"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  {editingTemplate && (
                    <Button
                      variant="outline"
                      onClick={resetTemplateForm}
                      data-testid="button-cancel-edit-template"
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    onClick={handleSaveTemplate}
                    disabled={createTemplateMutation.isPending || updateTemplateMutation.isPending}
                    data-testid="button-save-template"
                  >
                    {createTemplateMutation.isPending || updateTemplateMutation.isPending
                      ? "Saving..."
                      : editingTemplate
                      ? "Update Template"
                      : "Create Template"}
                  </Button>
                </div>
              </div>
            </div>

            {/* Existing Templates List */}
            <div>
              <h3 className="font-medium mb-3">Your Templates</h3>
              {templatesLoading ? (
                <div className="text-center text-muted-foreground py-4">Loading templates...</div>
              ) : goalTemplates.length === 0 ? (
                <div className="text-center text-muted-foreground py-8 border rounded-lg bg-muted/20">
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No templates yet. Create your first template above!</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {goalTemplates.map((template) => (
                    <div
                      key={template.id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                      data-testid={`template-item-${template.id}`}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{template.name}</span>
                          {template.teamId && teams && (
                            <Badge variant="secondary" className="text-xs">
                              {teams.find(t => t.id === template.teamId)?.name || "Team"}
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-xs capitalize">
                            {template.category || "general"}
                          </Badge>
                          <Badge 
                            className={`text-xs ${
                              priorityOptions.find(p => p.value === template.priority)?.color || 'bg-cyan-500'
                            }`}
                          >
                            {priorityOptions.find(p => p.value === template.priority)?.label || "Personal"}
                          </Badge>
                        </div>
                        {template.description && (
                          <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
                        )}
                        {template.defaultDurationDays && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Duration: {template.defaultDurationDays} days
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {template.goalId && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                              if (template.goalId && template.teamId) {
                                cloneGoalMutation.mutate({
                                  sourceGoalId: template.goalId,
                                  targetTeamIds: [template.teamId],
                                  targetAssigneeId: user?.id,
                                });
                              }
                            }}
                            disabled={cloneGoalMutation.isPending}
                            title="Create goal from this template"
                            data-testid={`button-use-template-${template.id}`}
                          >
                            <Copy className="h-4 w-4 mr-1" />
                            Use
                          </Button>
                        )}
                        {template.goalId ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setTemplatesDialogOpen(false);
                              setLocation(`/goals/${template.goalId}?template=true`);
                            }}
                            title="Configure template"
                            data-testid={`button-configure-template-${template.id}`}
                          >
                            <Settings className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditTemplate(template)}
                            data-testid={`button-edit-template-${template.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteTemplateMutation.mutate(template.id)}
                          className="text-destructive hover:text-destructive"
                          disabled={deleteTemplateMutation.isPending}
                          data-testid={`button-delete-template-${template.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}