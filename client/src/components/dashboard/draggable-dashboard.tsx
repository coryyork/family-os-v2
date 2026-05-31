import type React from "react";
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { GripVertical, Settings, X, Plus, RotateCcw, ChevronUp, ChevronDown, GripHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import WorldClocks from "./world-clocks";
import TrophyShelf from "./trophy-shelf";
import ActiveTimers from "./active-timers";
import TodayWork from "./today-work";
import TeamActivity from "./team-activity";
import TeamMemberTodos from "./team-member-todos";
import MyTodos from "./my-todos";
import { ActivityRingChallenge } from "./activity-ring-challenge";
import { TimeBoxing } from "./time-boxing";
import UserCalendarWidget from "./user-calendar-widget";
import ScorecardMetricsDashboard from "@/components/scorecard-metrics-dashboard";
import RecentGoals from "./recent-goals";
import MyAssignedIssues from "./critical-issues";
import WorldAtWork from "./world-at-work";
import WritingPad from "./writing-pad";
import OnlinePresenceWidget from "./online-presence-widget";
import HeadlinesWidget from "./headlines-widget";
import GoalClosureTracker from "./goal-closure-tracker";
import { useDashboardOptional } from "@/contexts/dashboard-context";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);
  
  return isMobile;
}

export interface WidgetConfig {
  id: string;
  name: string;
  visible: boolean;
  colSpan: 1 | 2 | 3 | 4;
  order: number;
}

export interface MobileWidgetConfig {
  id: string;
  name: string;
  visible: boolean;
  order: number;
}

export interface DashboardLayout {
  widgets: WidgetConfig[];
}

export interface MobileDashboardLayout {
  widgets: MobileWidgetConfig[];
}

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "online-presence", name: "Who's Online", visible: true, colSpan: 4, order: 0 },
  { id: "goal-closure", name: "Quarter Closure Tracker", visible: true, colSpan: 4, order: 1 },
  { id: "world-clocks", name: "World Clocks", visible: true, colSpan: 4, order: 1 },
  { id: "active-timers", name: "Active Timers", visible: true, colSpan: 4, order: 2 },
  { id: "today-work", name: "Today's Work", visible: true, colSpan: 4, order: 3 },
  { id: "trophy-shelf", name: "Trophy Shelf", visible: true, colSpan: 4, order: 4 },
  { id: "team-activity", name: "Team Activity", visible: true, colSpan: 2, order: 5 },
  { id: "my-todos", name: "My Todos", visible: true, colSpan: 2, order: 6 },
  { id: "activity-ring", name: "Activity Ring Challenge", visible: false, colSpan: 2, order: 7 },
  { id: "recent-goals", name: "Recent Goals", visible: true, colSpan: 2, order: 8 },
  { id: "time-boxing", name: "TimeBoxing", visible: false, colSpan: 2, order: 9 },
  { id: "my-issues", name: "My Assigned Issues", visible: true, colSpan: 2, order: 10 },
  { id: "team-member-todos", name: "Team Member Todos", visible: true, colSpan: 4, order: 11 },
  { id: "calendar", name: "Calendar", visible: true, colSpan: 4, order: 12 },
  { id: "scorecard", name: "Family Health Dashboard", visible: true, colSpan: 4, order: 13 },
  { id: "world-at-work", name: "World at Work", visible: false, colSpan: 2, order: 14 },
  { id: "writing-pad", name: "Writing Pad", visible: false, colSpan: 2, order: 15 },
  { id: "headlines", name: "Headlines", visible: false, colSpan: 2, order: 16 },
];

const DEFAULT_MOBILE_WIDGETS: MobileWidgetConfig[] = [
  { id: "online-presence", name: "Who's Online", visible: true, order: 0 },
  { id: "goal-closure", name: "Quarter Closure Tracker", visible: true, order: 1 },
  { id: "world-clocks", name: "World Clocks", visible: true, order: 1 },
  { id: "active-timers", name: "Active Timers", visible: true, order: 2 },
  { id: "today-work", name: "Today's Work", visible: true, order: 3 },
  { id: "trophy-shelf", name: "Trophy Shelf", visible: true, order: 4 },
  { id: "team-activity", name: "Team Activity", visible: true, order: 5 },
  { id: "my-todos", name: "My Todos", visible: true, order: 6 },
  { id: "activity-ring", name: "Activity Ring Challenge", visible: false, order: 7 },
  { id: "recent-goals", name: "Recent Goals", visible: true, order: 8 },
  { id: "time-boxing", name: "TimeBoxing", visible: false, order: 9 },
  { id: "my-issues", name: "My Assigned Issues", visible: true, order: 10 },
  { id: "team-member-todos", name: "Team Member Todos", visible: true, order: 11 },
  { id: "calendar", name: "Calendar", visible: true, order: 12 },
  { id: "scorecard", name: "Family Health Dashboard", visible: true, order: 13 },
  { id: "world-at-work", name: "World at Work", visible: false, order: 14 },
  { id: "writing-pad", name: "Writing Pad", visible: false, order: 15 },
  { id: "headlines", name: "Headlines", visible: false, order: 16 },
];

interface LegacyWidgetConfig {
  id: string;
  name: string;
  visible: boolean;
  column?: "left" | "right" | "full";
  colSpan?: 1 | 2 | 3 | 4;
  order: number;
}

function migrateWidgetConfig(widget: LegacyWidgetConfig): WidgetConfig {
  const visible = widget.visible !== undefined ? widget.visible : true;
  const order = typeof widget.order === 'number' && !isNaN(widget.order) ? widget.order : 0;
  
  if (widget.colSpan !== undefined && [1, 2, 3, 4].includes(widget.colSpan)) {
    return { ...widget, visible, order } as WidgetConfig;
  }
  let colSpan: 1 | 2 | 3 | 4 = 2;
  if (widget.column === "full") {
    colSpan = 4;
  } else if (widget.column === "left" || widget.column === "right") {
    colSpan = 2;
  }
  return {
    id: widget.id,
    name: widget.name,
    visible,
    colSpan,
    order,
  };
}

function mergeWithDefaultWidgets(savedWidgets: WidgetConfig[]): WidgetConfig[] {
  const savedIds = new Set(savedWidgets.map(w => w.id));
  const validDefaultIds = new Set(DEFAULT_WIDGETS.map(w => w.id));
  
  const validSavedWidgets = savedWidgets.filter(w => validDefaultIds.has(w.id));
  
  const missingWidgets = DEFAULT_WIDGETS
    .filter(w => !savedIds.has(w.id))
    .map(w => ({
      ...w,
      visible: true,
    }));
  
  const merged = [...validSavedWidgets, ...missingWidgets];
  
  merged.sort((a, b) => {
    const orderA = typeof a.order === 'number' && !isNaN(a.order) ? a.order : Infinity;
    const orderB = typeof b.order === 'number' && !isNaN(b.order) ? b.order : Infinity;
    return orderA - orderB;
  });
  
  const normalized = merged.map((w, i) => ({
    ...w,
    order: i,
    colSpan: w.colSpan && [1, 2, 3, 4].includes(w.colSpan) ? w.colSpan : 2,
    visible: w.visible !== undefined ? w.visible : true,
    name: w.name || DEFAULT_WIDGETS.find(d => d.id === w.id)?.name || w.id,
  }));
  
  const hasVisibleWidgets = normalized.some(w => w.visible);
  if (normalized.length === 0 || !hasVisibleWidgets) {
    return DEFAULT_WIDGETS;
  }
  
  return normalized as WidgetConfig[];
}

function mergeWithDefaultMobileWidgets(savedWidgets: MobileWidgetConfig[]): MobileWidgetConfig[] {
  const savedIds = new Set(savedWidgets.map(w => w.id));
  const validDefaultIds = new Set(DEFAULT_MOBILE_WIDGETS.map(w => w.id));
  
  const validSavedWidgets = savedWidgets.filter(w => validDefaultIds.has(w.id));
  
  const missingWidgets = DEFAULT_MOBILE_WIDGETS
    .filter(w => !savedIds.has(w.id))
    .map(w => ({
      ...w,
      visible: true,
    }));
  
  const merged = [...validSavedWidgets, ...missingWidgets];
  
  merged.sort((a, b) => {
    const orderA = typeof a.order === 'number' && !isNaN(a.order) ? a.order : Infinity;
    const orderB = typeof b.order === 'number' && !isNaN(b.order) ? b.order : Infinity;
    return orderA - orderB;
  });
  
  const normalized = merged.map((w, i) => ({
    ...w,
    order: i,
    visible: w.visible !== undefined ? w.visible : true,
    name: w.name || DEFAULT_MOBILE_WIDGETS.find(d => d.id === w.id)?.name || w.id,
  }));
  
  const hasVisibleWidgets = normalized.some(w => w.visible);
  if (normalized.length === 0 || !hasVisibleWidgets) {
    return DEFAULT_MOBILE_WIDGETS;
  }
  
  return normalized as MobileWidgetConfig[];
}

const WidgetComponent = ({ widgetId, teamId = "ALL" }: { widgetId: string; teamId?: string }) => {
  switch (widgetId) {
    case "world-clocks":
      return <WorldClocks />;
    case "trophy-shelf":
      return <TrophyShelf />;
    case "active-timers":
      return <ActiveTimers />;
    case "today-work":
      return <TodayWork />;
    case "team-activity":
      return <TeamActivity teamId={teamId} />;
    case "team-member-todos":
      return <TeamMemberTodos teamId={teamId} />;
    case "my-todos":
      return <MyTodos teamId={teamId} />;
    case "activity-ring":
      return <ActivityRingChallenge />;
    case "time-boxing":
      return <TimeBoxing />;
    case "calendar":
      return <UserCalendarWidget />;
    case "scorecard":
      return <ScorecardMetricsDashboard />;
    case "recent-goals":
      return <RecentGoals teamId={teamId} />;
    case "my-issues":
      return <MyAssignedIssues teamId={teamId} />;
    case "world-at-work":
      return <WorldAtWork />;
    case "writing-pad":
      return <WritingPad />;
    case "online-presence":
      return <OnlinePresenceWidget />;
    case "headlines":
      return <HeadlinesWidget teamId={teamId} />;
    case "goal-closure":
      return <GoalClosureTracker teamId={teamId} />;
    default:
      return null;
  }
};

interface GridEditableWidgetProps {
  widget: WidgetConfig;
  onRemove: (id: string) => void;
  onChangeColSpan: (id: string, colSpan: 1 | 2 | 3 | 4) => void;
  teamId: string;
}

function GridEditableWidget({ widget, onRemove, onChangeColSpan, teamId }: GridEditableWidgetProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  const [isResizing, setIsResizing] = useState(false);
  const [resizeStartX, setResizeStartX] = useState(0);
  const [initialColSpan, setInitialColSpan] = useState<1 | 2 | 3 | 4>(widget.colSpan);
  const [initialColumnWidth, setInitialColumnWidth] = useState(0);
  const widgetRef = useRef<HTMLDivElement>(null);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: isResizing ? 'none' : transition,
  };

  const getColSpanClass = (colSpan: number) => {
    switch (colSpan) {
      case 1: return "lg:col-span-1";
      case 2: return "lg:col-span-2";
      case 3: return "lg:col-span-3";
      case 4: return "lg:col-span-4";
      default: return "lg:col-span-1";
    }
  };

  const handleResizeStart = useCallback((e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    setInitialColSpan(widget.colSpan);
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    setResizeStartX(clientX);
    const columnWidth = widgetRef.current ? widgetRef.current.offsetWidth / widget.colSpan : 200;
    setInitialColumnWidth(columnWidth);
  }, [widget.colSpan]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const deltaX = clientX - resizeStartX;
      const columnsToAdd = Math.round(deltaX / initialColumnWidth);
      const newColSpan = Math.max(1, Math.min(4, initialColSpan + columnsToAdd)) as 1 | 2 | 3 | 4;
      if (newColSpan !== widget.colSpan) {
        onChangeColSpan(widget.id, newColSpan);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchmove', handleMouseMove);
    document.addEventListener('touchend', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchmove', handleMouseMove);
      document.removeEventListener('touchend', handleMouseUp);
    };
  }, [isResizing, resizeStartX, initialColSpan, initialColumnWidth, widget.colSpan, widget.id, onChangeColSpan]);

  const getEditColSpanClass = (colSpan: number) => {
    switch (colSpan) {
      case 1: return "col-span-1";
      case 2: return "col-span-1 md:col-span-2";
      case 3: return "col-span-1 md:col-span-2 lg:col-span-3";
      case 4: return "col-span-1 md:col-span-2 lg:col-span-4";
      default: return "col-span-1";
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative",
        getEditColSpanClass(widget.colSpan),
        isDragging && "opacity-50 z-50"
      )}
    >
      <div
        ref={widgetRef}
        className="relative ring-2 ring-primary/40 rounded-lg overflow-hidden bg-background"
      >
        <div className="absolute top-0 left-0 right-0 z-20 bg-slate-800 text-white px-3 py-1.5 flex items-center gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 hover:bg-white/20 rounded touch-manipulation"
          >
            <GripVertical className="h-4 w-4 text-white" />
          </div>
          <span className="font-medium text-sm flex-1 truncate text-white">{widget.name}</span>
          <span className="text-xs text-white/80">{widget.colSpan === 4 ? 'Full' : `${widget.colSpan} col`}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-white hover:bg-white/20 hover:text-white"
            onClick={() => onRemove(widget.id)}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
        <div className="pt-10">
          <WidgetComponent widgetId={widget.id} teamId={teamId} />
        </div>
        <div
          className={cn(
            "absolute top-10 bottom-0 right-0 w-3 cursor-ew-resize bg-primary/20 hover:bg-primary/40 transition-colors flex items-center justify-center",
            isResizing && "bg-primary/60"
          )}
          onMouseDown={handleResizeStart}
          onTouchStart={handleResizeStart}
        >
          <GripHorizontal className="h-4 w-4 text-primary rotate-90" />
        </div>
      </div>
    </div>
  );
}

interface MobileWidgetProps {
  widget: MobileWidgetConfig;
  isEditMode: boolean;
  isFirst: boolean;
  isLast: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  teamId: string;
}

function MobileWidget({ widget, isEditMode, isFirst, isLast, onRemove, onMoveUp, onMoveDown, teamId }: MobileWidgetProps) {
  return (
    <div
      className={cn(
        "relative",
        isEditMode && "ring-2 ring-dashed ring-primary/30 rounded-lg p-2"
      )}
    >
      {isEditMode && (
        <div className="absolute -top-2 -right-2 z-10 flex gap-1">
          <Button
            variant="destructive"
            size="icon"
            className="h-6 w-6 rounded-full shadow-md"
            onClick={() => onRemove(widget.id)}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}
      {isEditMode && (
        <div className="flex items-center gap-2 mb-2">
          <div className="flex flex-col gap-0.5">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              onClick={() => onMoveUp(widget.id)}
              disabled={isFirst}
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              onClick={() => onMoveDown(widget.id)}
              disabled={isLast}
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
          <span className="font-medium text-sm flex-1">{widget.name}</span>
        </div>
      )}
      <WidgetComponent widgetId={widget.id} teamId={teamId} />
    </div>
  );
}

interface DraggableDashboardProps {
  teamId?: string;
}

export function DraggableDashboard({ teamId = "ALL" }: DraggableDashboardProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [localIsEditMode, setLocalIsEditMode] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showAddWidget, setShowAddWidget] = useState(false);
  
  // Use context if available, otherwise use local state
  const dashboardContext = useDashboardOptional();
  const isEditMode = dashboardContext?.isEditMode ?? localIsEditMode;
  const setIsEditMode = dashboardContext?.setIsEditMode ?? setLocalIsEditMode;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 10,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const { data: preferences } = useQuery<{ widgetLayout?: string; mobileWidgetLayout?: string }>({
    queryKey: ["/api/dashboard/preferences"],
  });

  const [localLayout, setLocalLayout] = useState<WidgetConfig[] | null>(null);
  const [localMobileLayout, setLocalMobileLayout] = useState<MobileWidgetConfig[] | null>(null);

  const widgets = useMemo(() => {
    try {
      if (localLayout) {
        console.log("[Dashboard] Using localLayout:", localLayout?.length);
        return localLayout;
      }
      if (preferences?.widgetLayout) {
        console.log("[Dashboard] Parsing saved widgetLayout");
        const parsed = JSON.parse(preferences.widgetLayout);
        if (parsed?.widgets && Array.isArray(parsed.widgets)) {
          const migratedWidgets = parsed.widgets
            .filter((w: any) => w && typeof w === 'object' && w.id)
            .map((w: LegacyWidgetConfig) => {
              try {
                return migrateWidgetConfig(w);
              } catch (err) {
                console.error("[Dashboard] Failed to migrate widget:", w, err);
                return null;
              }
            })
            .filter((w: WidgetConfig | null): w is WidgetConfig => w !== null);
          const merged = mergeWithDefaultWidgets(migratedWidgets);
          console.log("[Dashboard] Merged widgets:", merged?.length, merged?.map(w => ({ id: w.id, visible: w.visible, order: w.order, colSpan: w.colSpan })));
          return merged;
        }
      }
      console.log("[Dashboard] Using DEFAULT_WIDGETS");
      return DEFAULT_WIDGETS;
    } catch (e) {
      console.error("[Dashboard] Critical error in widgets useMemo:", e);
      return DEFAULT_WIDGETS;
    }
  }, [preferences?.widgetLayout, localLayout]);

  const mobileWidgets = useMemo(() => {
    if (localMobileLayout) return localMobileLayout;
    if (preferences?.mobileWidgetLayout) {
      try {
        const parsed = JSON.parse(preferences.mobileWidgetLayout);
        if (parsed?.widgets && Array.isArray(parsed.widgets)) {
          const validWidgets = parsed.widgets
            .filter((w: any) => w && typeof w === 'object' && w.id)
            .map((w: any) => ({
              id: String(w.id),
              name: String(w.name || ''),
              visible: w.visible !== undefined ? Boolean(w.visible) : true,
              order: Number(w.order) || 0,
            }));
          return mergeWithDefaultMobileWidgets(validWidgets);
        }
      } catch (e) {
        console.error("Failed to parse mobile widget layout:", e);
      }
    }
    return DEFAULT_MOBILE_WIDGETS;
  }, [preferences?.mobileWidgetLayout, localMobileLayout]);

  const saveLayoutMutation = useMutation({
    mutationFn: async (layout: WidgetConfig[]) => {
      return apiRequest("PUT", "/api/dashboard/preferences/widget-layout", {
        widgetLayout: JSON.stringify({ widgets: layout }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/preferences"] });
      setLocalLayout(null);
      setIsEditMode(false);
      toast({ title: "Layout saved" });
    },
    onError: () => {
      toast({ title: "Failed to save layout", variant: "destructive" });
    },
  });

  const saveMobileLayoutMutation = useMutation({
    mutationFn: async (layout: MobileWidgetConfig[]) => {
      return apiRequest("PUT", "/api/dashboard/preferences/mobile-widget-layout", {
        mobileWidgetLayout: JSON.stringify({ widgets: layout }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/preferences"] });
      setLocalMobileLayout(null);
      setIsEditMode(false);
      toast({ title: "Mobile layout saved" });
    },
    onError: () => {
      toast({ title: "Failed to save mobile layout", variant: "destructive" });
    },
  });

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (over && active.id !== over.id) {
      const oldIndex = widgets.findIndex((w) => w.id === active.id);
      const newIndex = widgets.findIndex((w) => w.id === over.id);
      const newWidgets = arrayMove(widgets, oldIndex, newIndex).map((w, i) => ({
        ...w,
        order: i,
      }));
      setLocalLayout(newWidgets);
    }
  };

  const handleRemoveWidget = useCallback((widgetId: string) => {
    const newWidgets = widgets.map((w) =>
      w.id === widgetId ? { ...w, visible: false } : w
    );
    setLocalLayout(newWidgets);
  }, [widgets]);

  const handleAddWidget = useCallback((widgetId: string) => {
    const newWidgets = widgets.map((w) =>
      w.id === widgetId ? { ...w, visible: true } : w
    );
    setLocalLayout(newWidgets);
  }, [widgets]);

  const handleChangeColSpan = useCallback((widgetId: string, colSpan: 1 | 2 | 3 | 4) => {
    const newWidgets = widgets.map((w) =>
      w.id === widgetId ? { ...w, colSpan } : w
    );
    setLocalLayout(newWidgets);
  }, [widgets]);

  const handleResetLayout = useCallback(() => {
    setLocalLayout([...DEFAULT_WIDGETS]);
  }, []);

  const handleSaveLayout = useCallback(() => {
    const layoutToSave = localLayout || widgets;
    saveLayoutMutation.mutate(layoutToSave);
  }, [localLayout, widgets, saveLayoutMutation]);

  const handleCancelEdit = useCallback(() => {
    setLocalLayout(null);
    setLocalMobileLayout(null);
    setIsEditMode(false);
  }, []);

  const handleMobileRemoveWidget = useCallback((widgetId: string) => {
    const newWidgets = mobileWidgets.map((w) =>
      w.id === widgetId ? { ...w, visible: false } : w
    );
    setLocalMobileLayout(newWidgets);
  }, [mobileWidgets]);

  const handleMobileAddWidget = useCallback((widgetId: string) => {
    const newWidgets = mobileWidgets.map((w) =>
      w.id === widgetId ? { ...w, visible: true } : w
    );
    setLocalMobileLayout(newWidgets);
  }, [mobileWidgets]);

  const handleMobileMoveUp = useCallback((widgetId: string) => {
    const visibleMobile = mobileWidgets.filter((w) => w.visible).sort((a, b) => a.order - b.order);
    const currentIndex = visibleMobile.findIndex((w) => w.id === widgetId);
    if (currentIndex <= 0) return;
    
    const newVisible = [...visibleMobile];
    [newVisible[currentIndex - 1], newVisible[currentIndex]] = [newVisible[currentIndex], newVisible[currentIndex - 1]];
    
    const reordered = newVisible.map((w, i) => ({ ...w, order: i }));
    const hiddenMobile = mobileWidgets.filter((w) => !w.visible);
    setLocalMobileLayout([...reordered, ...hiddenMobile]);
  }, [mobileWidgets]);

  const handleMobileMoveDown = useCallback((widgetId: string) => {
    const visibleMobile = mobileWidgets.filter((w) => w.visible).sort((a, b) => a.order - b.order);
    const currentIndex = visibleMobile.findIndex((w) => w.id === widgetId);
    if (currentIndex >= visibleMobile.length - 1) return;
    
    const newVisible = [...visibleMobile];
    [newVisible[currentIndex], newVisible[currentIndex + 1]] = [newVisible[currentIndex + 1], newVisible[currentIndex]];
    
    const reordered = newVisible.map((w, i) => ({ ...w, order: i }));
    const hiddenMobile = mobileWidgets.filter((w) => !w.visible);
    setLocalMobileLayout([...reordered, ...hiddenMobile]);
  }, [mobileWidgets]);

  const handleMobileResetLayout = useCallback(() => {
    setLocalMobileLayout([...DEFAULT_MOBILE_WIDGETS]);
  }, []);

  const handleMobileSaveLayout = useCallback(() => {
    const layoutToSave = localMobileLayout || mobileWidgets;
    saveMobileLayoutMutation.mutate(layoutToSave);
  }, [localMobileLayout, mobileWidgets, saveMobileLayoutMutation]);

  const visibleWidgets = widgets.filter((w) => w.visible).sort((a, b) => a.order - b.order);
  const hiddenWidgets = widgets.filter((w) => !w.visible);
  const activeWidget = activeId ? widgets.find((w) => w.id === activeId) : null;
  
  const visibleMobileWidgets = mobileWidgets.filter((w) => w.visible).sort((a, b) => a.order - b.order);
  const hiddenMobileWidgets = mobileWidgets.filter((w) => !w.visible);
  
  const getColSpanClass = (colSpan: number) => {
    switch (colSpan) {
      case 1: return "col-span-1";
      case 2: return "col-span-1 md:col-span-2";
      case 3: return "col-span-1 md:col-span-2 lg:col-span-3";
      case 4: return "col-span-1 md:col-span-2 lg:col-span-4";
      default: return "col-span-1";
    }
  };

  if (isMobile) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isEditMode ? (
            <>
              <Button variant="outline" size="sm" onClick={handleCancelEdit}>
                Cancel
              </Button>
              <Button variant="outline" size="sm" onClick={handleMobileResetLayout}>
                <RotateCcw className="h-4 w-4 mr-1" />
                Reset
              </Button>
              <Sheet open={showAddWidget} onOpenChange={setShowAddWidget}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Plus className="h-4 w-4 mr-1" />
                    Add
                  </Button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>Add Widgets</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4 space-y-4">
                    {hiddenMobileWidgets.length === 0 ? (
                      <p className="text-muted-foreground text-sm">All widgets are visible</p>
                    ) : (
                      hiddenMobileWidgets.map((widget) => (
                        <div key={widget.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <span className="font-medium">{widget.name}</span>
                          <Button
                            size="sm"
                            onClick={() => {
                              handleMobileAddWidget(widget.id);
                              setShowAddWidget(false);
                            }}
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Add
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </SheetContent>
              </Sheet>
              <Button size="sm" onClick={handleMobileSaveLayout} disabled={saveMobileLayoutMutation.isPending}>
                {saveMobileLayoutMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </>
          ) : (
            // Only show the Customize button here if context is NOT available
            !dashboardContext && (
              <Button 
                variant="default" 
                size="sm" 
                onClick={() => setIsEditMode(true)}
                className="bg-primary/90 hover:bg-primary shadow-md hover:shadow-lg transition-all duration-200 gap-2"
              >
                <GripVertical className="h-4 w-4" />
                Customize
              </Button>
            )
          )}
        </div>

        {isEditMode ? (
          <div className="space-y-4 p-3 border-2 border-dashed border-primary/30 rounded-lg bg-muted/20">
            <p className="text-sm text-muted-foreground text-center">Use arrows to reorder widgets</p>
            {visibleMobileWidgets.map((widget, index) => (
              <MobileWidget
                key={widget.id}
                widget={widget}
                isEditMode={isEditMode}
                isFirst={index === 0}
                isLast={index === visibleMobileWidgets.length - 1}
                onRemove={handleMobileRemoveWidget}
                onMoveUp={handleMobileMoveUp}
                onMoveDown={handleMobileMoveDown}
                teamId={teamId}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleMobileWidgets.map((widget) => (
              <WidgetComponent key={widget.id} widgetId={widget.id} teamId={teamId} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-end gap-2">
        {isEditMode ? (
          <>
            <Button variant="outline" size="sm" onClick={handleCancelEdit}>
              Cancel
            </Button>
            <Button variant="outline" size="sm" onClick={handleResetLayout}>
              <RotateCcw className="h-4 w-4 mr-1" />
              Reset
            </Button>
            <Sheet open={showAddWidget} onOpenChange={setShowAddWidget}>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  Add Widget
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Add Widgets</SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-4">
                  {hiddenWidgets.length === 0 ? (
                    <p className="text-muted-foreground text-sm">All widgets are visible</p>
                  ) : (
                    hiddenWidgets.map((widget) => (
                      <div key={widget.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <span className="font-medium">{widget.name}</span>
                        <Button
                          size="sm"
                          onClick={() => {
                            handleAddWidget(widget.id);
                            setShowAddWidget(false);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </SheetContent>
            </Sheet>
            <Button size="sm" onClick={handleSaveLayout} disabled={saveLayoutMutation.isPending}>
              {saveLayoutMutation.isPending ? "Saving..." : "Save Layout"}
            </Button>
          </>
        ) : (
          // Only show the Customize button here if context is NOT available
          // (i.e., the button is shown in the header via DashboardProvider)
          !dashboardContext && (
            <Button 
              variant="default" 
              size="sm" 
              onClick={() => setIsEditMode(true)}
              className="bg-primary/90 hover:bg-primary shadow-md hover:shadow-lg transition-all duration-200 gap-2"
            >
              <GripVertical className="h-4 w-4" />
              Customize Dashboard
            </Button>
          )
        )}
      </div>

      {isEditMode ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={visibleWidgets.map((w) => w.id)}
            strategy={rectSortingStrategy}
          >
            <div className="p-4 border-2 border-dashed border-primary/30 rounded-lg bg-muted/20">
              <p className="text-sm text-muted-foreground text-center mb-4">Drag widgets to reorder. Drag the right edge to resize. Save when done.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {visibleWidgets.map((widget) => (
                  <GridEditableWidget
                    key={widget.id}
                    widget={widget}
                    onRemove={handleRemoveWidget}
                    onChangeColSpan={handleChangeColSpan}
                    teamId={teamId}
                  />
                ))}
              </div>
            </div>
          </SortableContext>

          <DragOverlay>
            {activeWidget ? (
              <div className="opacity-80 shadow-2xl pointer-events-none">
                <Card className="bg-primary/10 border-primary">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">{activeWidget.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="h-16 flex items-center justify-center text-muted-foreground">
                    {activeWidget.colSpan === 4 ? 'Full width' : `${activeWidget.colSpan} columns`}
                  </CardContent>
                </Card>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {visibleWidgets.map((widget) => (
            <div key={widget.id} className={getColSpanClass(widget.colSpan)}>
              <WidgetComponent widgetId={widget.id} teamId={teamId} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default DraggableDashboard;
