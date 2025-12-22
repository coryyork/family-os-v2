import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Plus, Trash2, Users, AlertCircle, Loader2, Save, FileText, MessageSquare, Calendar, Clock, CheckCircle2, Circle, ArrowRight, Eye, Pencil, X, Lock } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { format } from "date-fns";
import type { PeopleAnalyzerEntryWithRatings, User, PeopleAnalyzerReport, QuarterlyDiscussion } from "@shared/schema";

interface CoreValue {
  id: string;
  title: string;
  description: string;
}

interface MissionVisionValues {
  id: string;
  companyId: string;
  mission: string | null;
  vision: string | null;
  coreValues: CoreValue[];
}

const GWC_VALUES = [
  { key: "gets_it", label: "Gets It", description: "Does this person understand what the role requires and how to do it?" },
  { key: "wants_it", label: "Wants It", description: "Does this person genuinely want to do this job and have the motivation?" },
  { key: "capacity", label: "Capacity", description: "Does this person have the time, resources, and emotional capacity for the role?" },
];

type RatingValue = "plus" | "plus_minus" | "minus" | null;
type ActionValue = "keep" | "coach" | "change" | null;

// Types for enriched discussions
interface EnrichedDiscussion {
  id: string;
  reportId: string;
  status: "pending" | "in_progress" | "completed";
  quarter: string;
  dueDate: string | null;
  createdAt: string;
  completedAt?: string | null;
  initiatorId: string;
  participantId: string;
  initiator: { id: string; name: string; avatarUrl: string | null };
  participant: { id: string; name: string; avatarUrl: string | null };
  report: { id: string; title: string } | null;
  isInitiator: boolean;
  hasSelfAssessment: boolean;
  hasOtherAssessment: boolean;
  needsAction: boolean;
}

// Types for saved reports
interface SavedReport {
  id: string;
  title: string;
  description: string | null;
  reportData: {
    entries: Array<{
      id: string;
      userId?: string;
      name: string;
      position?: string;
      action?: string;
      ratings: Array<{ valueKey: string; rating: string }>;
    }>;
  };
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string; avatarUrl: string | null };
}

export default function PeopleAnalyzerPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { selectedTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [selectedPeople, setSelectedPeople] = useState<Set<string>>(new Set());
  const [showSaveReportDialog, setShowSaveReportDialog] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [showStartDiscussionDialog, setShowStartDiscussionDialog] = useState(false);
  const [selectedReportForDiscussion, setSelectedReportForDiscussion] = useState<SavedReport | null>(null);
  const [discussionQuarter, setDiscussionQuarter] = useState("");
  const [activeTab, setActiveTab] = useState("analyzer");
  
  // State for viewing/editing reports
  const [loadedReport, setLoadedReport] = useState<SavedReport | null>(null);
  const [loadedReportMode, setLoadedReportMode] = useState<"view" | "edit" | null>(null);
  const [editedReportData, setEditedReportData] = useState<SavedReport["reportData"] | null>(null);
  const [showEditReportDialog, setShowEditReportDialog] = useState(false);
  const [editingReport, setEditingReport] = useState<SavedReport | null>(null);
  const [editReportTitle, setEditReportTitle] = useState("");
  const [editReportDescription, setEditReportDescription] = useState("");
  
  const { data: mvv, isLoading: mvvLoading } = useQuery<MissionVisionValues>({
    queryKey: ["/api/mission-vision-values", { companyId: user?.companyId }],
    queryFn: async () => {
      const res = await fetch("/api/mission-vision-values", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch mission/vision/values");
      return res.json();
    },
    enabled: !!user?.companyId,
  });

  const { data: entries = [], isLoading: entriesLoading } = useQuery<PeopleAnalyzerEntryWithRatings[]>({
    queryKey: ["/api/people-analyzer"],
  });

  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/companies/users"],
  });

  // Fetch saved reports
  const { data: savedReports = [], isLoading: reportsLoading, refetch: refetchReports, error: reportsError, isError: reportsIsError } = useQuery<SavedReport[]>({
    queryKey: ["/api/people-analyzer/reports"],
    staleTime: 0, // Always consider data stale to ensure fresh fetches
  });
  
  // Debug logging for reports
  console.log("📊 Reports Query Debug:", { 
    savedReports, 
    reportsLoading, 
    reportsIsError, 
    reportsError,
    reportsCount: savedReports?.length 
  });

  // Fetch active quarterly discussions
  const { data: activeDiscussions = [], isLoading: discussionsLoading } = useQuery<EnrichedDiscussion[]>({
    queryKey: ["/api/quarterly-discussions/active"],
  });

  // Fetch all discussions (for history)
  const { data: allDiscussions = [] } = useQuery<EnrichedDiscussion[]>({
    queryKey: ["/api/quarterly-discussions"],
  });

  const allValues = useMemo(() => {
    const coreValueColumns = (mvv?.coreValues || []).map(cv => ({
      key: cv.id,
      label: cv.title,
      description: cv.description,
    }));
    return [...coreValueColumns, ...GWC_VALUES];
  }, [mvv?.coreValues]);

  // When a report is loaded, we use its entries (or edited data if in edit mode); otherwise use live entries
  // PRIVACY: If user is NOT the creator of the report, only show their own entry
  const displayEntries = useMemo(() => {
    if (loadedReport) {
      // Use edited data if in edit mode, otherwise use original report data
      const dataSource = loadedReportMode === "edit" && editedReportData 
        ? editedReportData.entries 
        : loadedReport.reportData.entries;
      
      // Check if current user is the creator of the report
      const isCreator = loadedReport.createdBy?.id === user?.id;
      
      // Filter entries: creators see all, participants only see their own
      const filteredData = isCreator 
        ? dataSource 
        : dataSource.filter(entry => entry.userId === user?.id);
      
      // Transform loaded report entries to match PeopleAnalyzerEntryWithRatings structure
      return filteredData.map(entry => ({
        id: entry.id,
        name: entry.name,
        position: entry.position || null,
        action: (entry.action || null) as ActionValue,
        companyId: user?.companyId || "",
        ratings: (entry.ratings || []).map(r => ({
          id: `${entry.id}-${r.valueKey}`,
          entryId: entry.id,
          valueKey: r.valueKey,
          // Handle empty string ratings as null
          rating: (r.rating && r.rating !== "" ? r.rating : null) as RatingValue,
        })),
      })) as PeopleAnalyzerEntryWithRatings[];
    }
    return entries;
  }, [loadedReport, loadedReportMode, editedReportData, entries, user?.companyId, user?.id]);

  const addPeopleMutation = useMutation({
    mutationFn: async (users: Array<{ name: string; userId: string }>) => {
      // Add all selected users in parallel
      await Promise.all(
        users.map(u => apiRequest("POST", "/api/people-analyzer", {
          name: u.name,
          userId: u.userId,
        }))
      );
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      setShowAddDialog(false);
      setSelectedUserIds(new Set());
      toast({ title: `${variables.length} ${variables.length === 1 ? 'person' : 'people'} added successfully` });
    },
    onError: () => {
      toast({ title: "Failed to add people", variant: "destructive" });
    },
  });

  const updateRatingMutation = useMutation({
    mutationFn: async (data: { entryId: string; valueKey: string; rating: RatingValue }) => {
      return apiRequest("PATCH", `/api/people-analyzer/${data.entryId}/rating`, {
        valueKey: data.valueKey,
        rating: data.rating,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
    },
  });

  const updateActionMutation = useMutation({
    mutationFn: async (data: { entryId: string; action: ActionValue }) => {
      return apiRequest("PATCH", `/api/people-analyzer/${data.entryId}/action`, {
        action: data.action,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
    },
  });

  const deletePersonMutation = useMutation({
    mutationFn: async (entryId: string) => {
      return apiRequest("DELETE", `/api/people-analyzer/${entryId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      toast({ title: "Person removed" });
    },
  });

  const deleteSelectedMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map(id => apiRequest("DELETE", `/api/people-analyzer/${id}`)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer"] });
      setSelectedPeople(new Set());
      toast({ title: "Selected people removed" });
    },
  });

  // Save report mutation
  const saveReportMutation = useMutation({
    mutationFn: async (data: { title: string; description: string; reportData: any }) => {
      return apiRequest("POST", "/api/people-analyzer/reports", data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer/reports"] });
      setShowSaveReportDialog(false);
      setReportTitle("");
      setReportDescription("");
      setActiveTab("reports");
      toast({ title: "Report saved successfully" });
    },
    onError: () => {
      toast({ title: "Failed to save report", variant: "destructive" });
    },
  });

  // Delete report mutation
  const deleteReportMutation = useMutation({
    mutationFn: async (reportId: string) => {
      return apiRequest("DELETE", `/api/people-analyzer/reports/${reportId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer/reports"] });
      toast({ title: "Report deleted" });
    },
  });

  const updateReportMutation = useMutation({
    mutationFn: async ({ reportId, title, description, reportData }: { 
      reportId: string; 
      title?: string; 
      description?: string;
      reportData?: SavedReport['reportData'];
    }) => {
      return apiRequest("PATCH", `/api/people-analyzer/reports/${reportId}`, { title, description, reportData });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer/reports"] });
      setShowEditReportDialog(false);
      setEditingReport(null);
      
      // If we were editing report data, update loaded report and exit edit mode
      if (variables.reportData && loadedReport) {
        setLoadedReport({
          ...loadedReport,
          reportData: variables.reportData,
        });
        setLoadedReportMode("view");
        setEditedReportData(null);
      }
      
      toast({ title: "Report updated successfully" });
    },
    onError: (error: any) => {
      const message = error?.message || "Failed to update report";
      toast({ title: message, variant: "destructive" });
    },
  });

  // Start quarterly discussion mutation (single)
  const startDiscussionMutation = useMutation({
    mutationFn: async (data: { reportId: string; participantId: string; quarter: string }) => {
      return apiRequest("POST", `/api/people-analyzer/reports/${data.reportId}/discussions`, {
        participantId: data.participantId,
        quarter: data.quarter,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions/active"] });
      setShowStartDiscussionDialog(false);
      setSelectedReportForDiscussion(null);
      setDiscussionParticipantId("");
      setDiscussionQuarter("");
      setActiveTab("discussions");
      toast({ title: "Quarterly discussion started", description: "Both parties will be notified to provide feedback." });
    },
    onError: () => {
      toast({ title: "Failed to start discussion", variant: "destructive" });
    },
  });

  // Batch start quarterly discussions mutation (for all users in report)
  const batchStartDiscussionMutation = useMutation({
    mutationFn: async (data: { reportId: string; quarter: string }) => {
      return apiRequest("POST", `/api/people-analyzer/reports/${data.reportId}/batch-discussions`, {
        quarter: data.quarter,
      });
    },
    onSuccess: async (response: any) => {
      await queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/quarterly-discussions/active"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/people-analyzer/reports"] });
      setShowStartDiscussionDialog(false);
      setSelectedReportForDiscussion(null);
      setDiscussionQuarter("");
      setActiveTab("discussions");
      
      const created = response?.summary?.created || 0;
      const skipped = response?.summary?.skipped || 0;
      
      if (created > 0) {
        const description = skipped > 0 
          ? `${skipped} participant(s) were skipped (already have discussions or not linked).`
          : "All participants will be notified to provide feedback.";
        toast({ 
          title: `Created ${created} 1-on-1 discussion${created > 1 ? 's' : ''}`, 
          description
        });
      } else {
        toast({ 
          title: "No new discussions created", 
          description: "All participants already have active discussions for this quarter.",
          variant: "destructive"
        });
      }
    },
    onError: (error: any) => {
      const message = error?.message || "Failed to start batch discussions";
      toast({ title: message, variant: "destructive" });
    },
  });

  const handleAddPeople = () => {
    if (selectedUserIds.size === 0) return;
    const usersToAdd = companyUsers
      .filter(u => selectedUserIds.has(u.id))
      .map(u => ({ name: u.name, userId: u.id }));
    if (usersToAdd.length === 0) return;
    
    addPeopleMutation.mutate(usersToAdd);
  };
  
  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds(prev => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };
  
  const toggleSelectAllUsers = () => {
    if (selectedUserIds.size === availableUsers.length) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(availableUsers.map(u => u.id)));
    }
  };

  const getRating = (entry: PeopleAnalyzerEntryWithRatings, valueKey: string): RatingValue => {
    const rating = entry.ratings?.find(r => r.valueKey === valueKey);
    return rating?.rating as RatingValue || null;
  };

  const handleRatingChange = (entryId: string, valueKey: string, rating: string) => {
    const ratingValue = rating === "none" ? null : rating as RatingValue;
    
    // If editing a loaded report, update local state instead of calling API
    if (loadedReport && loadedReportMode === "edit" && editedReportData) {
      setEditedReportData(prev => {
        if (!prev) return prev;
        return {
          entries: prev.entries.map(entry => {
            if (entry.id !== entryId) return entry;
            const existingRatingIndex = entry.ratings.findIndex(r => r.valueKey === valueKey);
            const newRatings = [...entry.ratings];
            if (existingRatingIndex >= 0) {
              newRatings[existingRatingIndex] = { valueKey, rating: ratingValue || "" };
            } else {
              newRatings.push({ valueKey, rating: ratingValue || "" });
            }
            return { ...entry, ratings: newRatings };
          }),
        };
      });
      return;
    }
    
    updateRatingMutation.mutate({ entryId, valueKey, rating: ratingValue });
  };

  const handleActionChange = (entryId: string, action: string) => {
    const actionValue = action === "none" ? null : action as ActionValue;
    
    // If editing a loaded report, update local state instead of calling API
    if (loadedReport && loadedReportMode === "edit" && editedReportData) {
      setEditedReportData(prev => {
        if (!prev) return prev;
        return {
          entries: prev.entries.map(entry => {
            if (entry.id !== entryId) return entry;
            return { ...entry, action: actionValue || "" };
          }),
        };
      });
      return;
    }
    
    updateActionMutation.mutate({ entryId, action: actionValue });
  };

  const toggleSelectPerson = (id: string) => {
    // Only works on live entries, not when viewing a saved report
    if (loadedReport) return;
    const newSelected = new Set(selectedPeople);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedPeople(newSelected);
  };

  const toggleSelectAll = () => {
    // Only works on live entries, not when viewing a saved report
    if (loadedReport) return;
    if (selectedPeople.size === entries.length) {
      setSelectedPeople(new Set());
    } else {
      setSelectedPeople(new Set(entries.map(e => e.id)));
    }
  };

  const getRatingDisplay = (rating: RatingValue) => {
    switch (rating) {
      case "plus": return { text: "+", color: "text-green-600 bg-green-50 dark:bg-green-950", score: 1 };
      case "plus_minus": return { text: "+/-", color: "text-amber-600 bg-amber-50 dark:bg-amber-950", score: 0.5 };
      case "minus": return { text: "-", color: "text-red-600 bg-red-50 dark:bg-red-950", score: 0 };
      default: return { text: "", color: "bg-muted", score: 0 };
    }
  };

  const getActionDisplay = (action: ActionValue) => {
    switch (action) {
      case "keep": return { text: "Keep", color: "text-green-700 bg-green-100 dark:bg-green-900 border-green-300" };
      case "coach": return { text: "Coach", color: "text-amber-700 bg-amber-100 dark:bg-amber-900 border-amber-300" };
      case "change": return { text: "Change", color: "text-red-700 bg-red-100 dark:bg-red-900 border-red-300" };
      default: return { text: "—", color: "bg-muted border-border" };
    }
  };

  const calculateScore = (entry: PeopleAnalyzerEntryWithRatings): { score: number; total: number; percentage: number } => {
    let score = 0;
    let ratedCount = 0;
    
    allValues.forEach(value => {
      const rating = getRating(entry, value.key);
      if (rating) {
        ratedCount++;
        const display = getRatingDisplay(rating);
        score += display.score;
      }
    });
    
    const percentage = ratedCount > 0 ? Math.round((score / ratedCount) * 100) : 0;
    return { score, total: ratedCount, percentage };
  };

  const getScoreColor = (percentage: number) => {
    if (percentage >= 80) return "text-green-600 bg-green-50 dark:bg-green-950";
    if (percentage >= 50) return "text-amber-600 bg-amber-50 dark:bg-amber-950";
    return "text-red-600 bg-red-50 dark:bg-red-950";
  };

  const existingNames = new Set(entries.map(e => e.name.toLowerCase()));
  const availableUsers = companyUsers.filter(u => !existingNames.has(u.name.toLowerCase()));

  const isLoading = mvvLoading || entriesLoading;

  // Save current analyzer state as a report
  const handleSaveReport = () => {
    if (!reportTitle.trim()) return;
    
    const reportData = {
      entries: entries.map(entry => ({
        id: entry.id,
        userId: entry.userId || undefined,
        name: entry.name,
        position: entry.position || undefined,
        action: entry.action || undefined,
        ratings: entry.ratings?.map(r => ({
          valueKey: r.valueKey,
          rating: r.rating || "",
        })) || [],
      })),
    };
    
    saveReportMutation.mutate({
      title: reportTitle.trim(),
      description: reportDescription.trim(),
      reportData,
    });
  };

  // Get current quarter options
  const getQuarterOptions = () => {
    const now = new Date();
    const year = now.getFullYear();
    const currentQuarter = Math.ceil((now.getMonth() + 1) / 3);
    const options = [];
    
    for (let i = 0; i < 4; i++) {
      const q = ((currentQuarter - 1 + i) % 4) + 1;
      const y = year + Math.floor((currentQuarter - 1 + i) / 4);
      options.push(`Q${q} ${y}`);
    }
    
    return options;
  };

  // Get status badge for discussions
  const getDiscussionStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-300">Pending</Badge>;
      case "in_progress":
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">In Progress</Badge>;
      case "completed":
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">Completed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (teamsLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar 
          user={user}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  const hasCoreValues = (mvv?.coreValues?.length ?? 0) > 0;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams}
        selectedTeamId={selectedTeamId}
        onTeamChange={handleTeamChange}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-1.5 h-10 bg-orange-500 rounded-full"></div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">THE PEOPLE ANALYZER™</h1>
          </div>

          {/* Active Quarterly Discussions Banner */}
          {activeDiscussions.filter(d => d.needsAction).length > 0 && (
            <Card className="mb-6 border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <MessageSquare className="w-5 h-5 text-blue-600" />
                    <div>
                      <h3 className="font-semibold text-blue-900 dark:text-blue-100">
                        Active Quarterly Discussions
                      </h3>
                      <p className="text-sm text-blue-700 dark:text-blue-300">
                        You have {activeDiscussions.filter(d => d.needsAction).length} discussion(s) requiring your feedback
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="border-blue-300 text-blue-700 hover:bg-blue-100"
                    onClick={() => setActiveTab("discussions")}
                    data-testid="button-view-discussions"
                  >
                    View Discussions
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !hasCoreValues ? (
            <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <AlertCircle className="w-6 h-6 text-amber-600 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">No Core Values Defined</h3>
                    <p className="text-amber-800 dark:text-amber-200 text-sm mb-4">
                      You need to define your organization's core values before using the People Analyzer. 
                      Core values are the foundation for evaluating team members.
                    </p>
                    <Link href="/mission-vision-values">
                      <Button className="bg-amber-600 hover:bg-amber-700 text-white" data-testid="button-setup-values">
                        Set Up Core Values
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Tabs value={activeTab} onValueChange={(value) => {
              setActiveTab(value);
              if (value === "reports") {
                refetchReports();
              }
            }} className="space-y-4">
              <TabsList className="grid w-full max-w-md grid-cols-3">
                <TabsTrigger value="analyzer" data-testid="tab-analyzer">
                  <Users className="w-4 h-4 mr-2" />
                  Analyzer
                </TabsTrigger>
                <TabsTrigger value="reports" data-testid="tab-reports">
                  <FileText className="w-4 h-4 mr-2" />
                  Reports
                  {savedReports.length > 0 && (
                    <Badge variant="secondary" className="ml-2">{savedReports.length}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="discussions" data-testid="tab-discussions">
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Discussions
                  {activeDiscussions.filter(d => d.needsAction).length > 0 && (
                    <Badge variant="destructive" className="ml-2">{activeDiscussions.filter(d => d.needsAction).length}</Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              {/* Analyzer Tab */}
              <TabsContent value="analyzer" className="space-y-4">
                {/* Loaded Report Banner */}
                {loadedReport && (
                  <Card className={`mb-4 ${
                    loadedReportMode === "edit" 
                      ? "border-orange-200 bg-orange-50 dark:bg-orange-950/30" 
                      : "border-blue-200 bg-blue-50 dark:bg-blue-950/30"
                  }`}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            loadedReportMode === "edit"
                              ? "bg-orange-100 dark:bg-orange-900"
                              : "bg-blue-100 dark:bg-blue-900"
                          }`}>
                            {loadedReportMode === "edit" ? (
                              <Pencil className="w-5 h-5 text-orange-600" />
                            ) : (
                              <Eye className="w-5 h-5 text-blue-600" />
                            )}
                          </div>
                          <div>
                            <div className={`font-semibold ${
                              loadedReportMode === "edit"
                                ? "text-orange-900 dark:text-orange-100"
                                : "text-blue-900 dark:text-blue-100"
                            }`}>
                              {loadedReportMode === "edit" ? "Editing Report: " : "Viewing Report: "}
                              {loadedReport.title}
                            </div>
                            <div className={`text-sm ${
                              loadedReportMode === "edit"
                                ? "text-orange-700 dark:text-orange-300"
                                : "text-blue-700 dark:text-blue-300"
                            }`}>
                              {loadedReportMode === "edit" && editedReportData 
                                ? editedReportData.entries.length 
                                : loadedReport.reportData.entries.length} people • Saved {format(new Date(loadedReport.createdAt), "MMM d, yyyy")}
                              {loadedReport.description && <span className="ml-2">• {loadedReport.description}</span>}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {loadedReportMode === "edit" ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  // Cancel editing and revert to view mode
                                  setLoadedReportMode("view");
                                  setEditedReportData(null);
                                }}
                                className="border-orange-300 text-orange-700 hover:bg-orange-100"
                                data-testid="button-cancel-edit-report"
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => {
                                  if (editedReportData) {
                                    updateReportMutation.mutate({
                                      reportId: loadedReport.id,
                                      title: loadedReport.title,
                                      description: loadedReport.description || "",
                                      reportData: editedReportData,
                                    });
                                  }
                                }}
                                disabled={updateReportMutation.isPending}
                                className="bg-orange-500 hover:bg-orange-600 text-white"
                                data-testid="button-save-report-changes"
                              >
                                <Save className="w-4 h-4 mr-2" />
                                {updateReportMutation.isPending ? "Saving..." : "Save Changes"}
                              </Button>
                            </>
                          ) : (
                            <>
                              {(() => {
                                // Check if this report is locked
                                const hasActiveDiscussion = allDiscussions.some(
                                  d => d.report?.id === loadedReport.id && (d.status === "pending" || d.status === "in_progress")
                                );
                                
                                if (hasActiveDiscussion) {
                                  return (
                                    <div className="flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
                                      <Lock className="w-3 h-3" />
                                      Locked (1-on-1 in progress)
                                    </div>
                                  );
                                }
                                
                                return (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      // Switch to edit mode
                                      setLoadedReportMode("edit");
                                      setEditedReportData({ ...loadedReport.reportData });
                                      toast({ title: "Editing report - make changes and save" });
                                    }}
                                    className="border-blue-300 text-blue-700 hover:bg-blue-100"
                                    data-testid="button-edit-loaded-report"
                                  >
                                    <Pencil className="w-4 h-4 mr-2" />
                                    Edit Ratings
                                  </Button>
                                );
                              })()}
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setLoadedReport(null);
                              setLoadedReportMode(null);
                              setEditedReportData(null);
                            }}
                            className={loadedReportMode === "edit" 
                              ? "text-orange-600 hover:bg-orange-100" 
                              : "text-blue-600 hover:bg-blue-100"
                            }
                            data-testid="button-close-loaded-report"
                          >
                            <X className="w-4 h-4 mr-2" />
                            Close
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Only show action buttons when not viewing a saved report */}
                {!loadedReport && (
                  <div className="flex items-center gap-3 mb-6">
                    <Button
                      onClick={() => setShowAddDialog(true)}
                      className="bg-orange-500 hover:bg-orange-600 text-white"
                      data-testid="button-add-person"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add People
                    </Button>
                    {entries.length > 0 && (
                      <Button
                        variant="outline"
                        onClick={() => setShowSaveReportDialog(true)}
                        data-testid="button-save-report"
                      >
                        <Save className="w-4 h-4 mr-2" />
                        Save Report
                      </Button>
                    )}
                    {selectedPeople.size > 0 && (
                      <Button
                        variant="destructive"
                        onClick={() => deleteSelectedMutation.mutate(Array.from(selectedPeople))}
                        disabled={deleteSelectedMutation.isPending}
                        data-testid="button-delete-selected"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete Selected ({selectedPeople.size})
                      </Button>
                    )}
                  </div>
                )}

                <Card className="overflow-hidden border-border">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse" style={{ minWidth: `${Math.max(900, 180 + allValues.length * 60 + 160)}px` }}>
                      <thead>
                        <tr className="border-b-2 border-border">
                          <th className="w-12 p-3 border-r border-border bg-muted/50">
                            {!loadedReport && (
                              <Checkbox
                                checked={displayEntries.length > 0 && selectedPeople.size === displayEntries.length}
                                onCheckedChange={toggleSelectAll}
                                data-testid="checkbox-select-all"
                              />
                            )}
                          </th>
                          <th className="text-left p-4 min-w-[180px] border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-sm uppercase tracking-wider">NAME</span>
                          </th>
                          {allValues.map((value) => (
                            <th
                              key={value.key}
                              className="relative w-14 border-r border-border bg-muted/50"
                              style={{ height: "130px" }}
                            >
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <div
                                      className="absolute whitespace-nowrap text-xs font-semibold text-muted-foreground cursor-help"
                                      style={{
                                        bottom: "10px",
                                        left: "50%",
                                        transform: "rotate(-55deg)",
                                        transformOrigin: "left bottom",
                                        maxWidth: "110px",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {value.label}
                                    </div>
                                  </TooltipTrigger>
                                  {value.description && (
                                    <TooltipContent side="top" className="max-w-xs">
                                      <p className="font-semibold mb-1">{value.label}</p>
                                      <p className="text-sm">{value.description}</p>
                                    </TooltipContent>
                                  )}
                                </Tooltip>
                              </TooltipProvider>
                            </th>
                          ))}
                          <th className="w-16 p-2 border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-xs uppercase">Score</span>
                          </th>
                          <th className="w-24 p-2 border-r border-border bg-muted/50">
                            <span className="text-orange-500 font-bold text-xs uppercase">Action</span>
                          </th>
                          <th className="w-12 p-3 bg-muted/50"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayEntries.length === 0 ? (
                          <tr>
                            <td colSpan={allValues.length + 5} className="text-center py-16 text-muted-foreground">
                              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
                              <p className="text-lg font-medium">No people added yet</p>
                              <p className="text-sm mt-1">Click "Add Person" to get started</p>
                            </td>
                          </tr>
                        ) : (
                          displayEntries.map((entry, rowIndex) => {
                            const scoreData = calculateScore(entry);
                            const actionDisplay = getActionDisplay(entry.action as ActionValue);
                            
                            return (
                              <tr
                                key={entry.id}
                                className={`border-b border-border transition-colors ${
                                  rowIndex % 2 === 1 ? "bg-muted/30" : "bg-background"
                                } ${selectedPeople.has(entry.id) ? "!bg-orange-50 dark:!bg-orange-950/30" : ""}`}
                                data-testid={`row-person-${entry.id}`}
                              >
                                <td className="p-3 border-r border-border text-center">
                                  {!loadedReport && (
                                    <Checkbox
                                      checked={selectedPeople.has(entry.id)}
                                      onCheckedChange={() => toggleSelectPerson(entry.id)}
                                      data-testid={`checkbox-person-${entry.id}`}
                                    />
                                  )}
                                </td>
                                <td className="p-3 border-r border-border">
                                  <div className="font-semibold text-foreground text-sm">{entry.name}</div>
                                  {entry.position && (
                                    <div className="text-xs text-muted-foreground mt-0.5">{entry.position}</div>
                                  )}
                                </td>
                                {allValues.map((value) => {
                                  const rating = getRating(entry, value.key);
                                  const display = getRatingDisplay(rating);
                                  return (
                                    <td
                                      key={value.key}
                                      className="p-1 border-r border-border text-center"
                                    >
                                      <Select
                                        value={rating || "none"}
                                        onValueChange={(val) => handleRatingChange(entry.id, value.key, val)}
                                        disabled={loadedReport && loadedReportMode !== "edit"}
                                      >
                                        <SelectTrigger
                                          className={`w-12 h-10 mx-auto text-center font-bold text-lg border-0 shadow-none ${display.color}`}
                                          data-testid={`rating-${entry.id}-${value.key}`}
                                        >
                                          <SelectValue>{display.text || "—"}</SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="none">
                                            <span className="text-muted-foreground">—</span>
                                          </SelectItem>
                                          <SelectItem value="plus">
                                            <span className="text-green-600 font-bold text-lg">+</span>
                                          </SelectItem>
                                          <SelectItem value="plus_minus">
                                            <span className="text-amber-600 font-bold text-lg">+/-</span>
                                          </SelectItem>
                                          <SelectItem value="minus">
                                            <span className="text-red-600 font-bold text-lg">-</span>
                                          </SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </td>
                                  );
                                })}
                                <td className="p-2 border-r border-border text-center">
                                  <div className={`inline-flex items-center justify-center w-12 h-10 rounded font-bold text-sm ${getScoreColor(scoreData.percentage)}`}>
                                    {scoreData.total > 0 ? `${scoreData.percentage}%` : "—"}
                                  </div>
                                </td>
                                <td className="p-2 border-r border-border text-center">
                                  <Select
                                    value={entry.action || "none"}
                                    onValueChange={(val) => handleActionChange(entry.id, val)}
                                    disabled={loadedReport && loadedReportMode !== "edit"}
                                  >
                                    <SelectTrigger
                                      className={`w-20 h-10 mx-auto text-center font-semibold text-sm border ${actionDisplay.color}`}
                                      data-testid={`action-${entry.id}`}
                                    >
                                      <SelectValue>{actionDisplay.text}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="none">
                                        <span className="text-muted-foreground">—</span>
                                      </SelectItem>
                                      <SelectItem value="keep">
                                        <span className="text-green-600 font-semibold">Keep</span>
                                      </SelectItem>
                                      <SelectItem value="coach">
                                        <span className="text-amber-600 font-semibold">Coach</span>
                                      </SelectItem>
                                      <SelectItem value="change">
                                        <span className="text-red-600 font-semibold">Change</span>
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </td>
                                <td className="p-2 text-center">
                                  {!loadedReport && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                      onClick={() => deletePersonMutation.mutate(entry.id)}
                                      disabled={deletePersonMutation.isPending}
                                      data-testid={`button-delete-${entry.id}`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              </TabsContent>

              {/* Reports Tab */}
              <TabsContent value="reports" className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold">Saved Reports</h2>
                </div>

                {reportsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : savedReports.length === 0 ? (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <FileText className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                      <h3 className="font-semibold text-lg mb-2">No Saved Reports</h3>
                      <p className="text-muted-foreground text-sm mb-4">
                        Save your current analyzer state as a report to track progress over time.
                      </p>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setActiveTab("analyzer");
                          setTimeout(() => setShowSaveReportDialog(true), 100);
                        }}
                      >
                        <Save className="w-4 h-4 mr-2" />
                        Save Current Analyzer
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {savedReports.map((report) => (
                      <Card key={report.id} data-testid={`report-${report.id}`}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <h3 className="font-semibold text-lg">{report.title}</h3>
                              {report.description && (
                                <p className="text-sm text-muted-foreground mt-1">{report.description}</p>
                              )}
                              <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {format(new Date(report.createdAt), "MMM d, yyyy")}
                                </div>
                                <div className="flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  {report.reportData.entries.length} people
                                </div>
                                {report.createdBy && (
                                  <div className="flex items-center gap-1">
                                    <Avatar className="w-4 h-4">
                                      <AvatarImage src={report.createdBy.avatarUrl || undefined} />
                                      <AvatarFallback className="text-[8px]">
                                        {report.createdBy.name?.slice(0, 2).toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                    {report.createdBy.name}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {(() => {
                                // Check if report is locked (has active/in-progress discussions)
                                const hasActiveDiscussion = allDiscussions.some(
                                  d => d.report?.id === report.id && (d.status === "pending" || d.status === "in_progress")
                                );
                                const isLocked = hasActiveDiscussion;
                                
                                return (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setLoadedReport(report);
                                        setLoadedReportMode("view");
                                        setEditedReportData(null);
                                        setActiveTab("analyzer");
                                        toast({ title: `Viewing report: ${report.title}` });
                                      }}
                                      data-testid={`button-view-report-${report.id}`}
                                    >
                                      <Eye className="w-4 h-4 mr-2" />
                                      View
                                    </Button>
                                    {!isLocked && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          // Load report in edit mode
                                          setLoadedReport(report);
                                          setLoadedReportMode("edit");
                                          setEditedReportData({ ...report.reportData });
                                          setActiveTab("analyzer");
                                          toast({ title: `Editing report: ${report.title}` });
                                        }}
                                        data-testid={`button-edit-report-${report.id}`}
                                      >
                                        <Pencil className="w-4 h-4 mr-2" />
                                        Edit
                                      </Button>
                                    )}
                                    {isLocked && (
                                      <div className="flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
                                        <Lock className="w-3 h-3" />
                                        Locked
                                      </div>
                                    )}
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedReportForDiscussion(report);
                                        setShowStartDiscussionDialog(true);
                                      }}
                                      data-testid={`button-start-discussion-${report.id}`}
                                    >
                                      <MessageSquare className="w-4 h-4 mr-2" />
                                      Start 1-on-1
                                    </Button>
                                    {!isLocked && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                        onClick={() => deleteReportMutation.mutate(report.id)}
                                        data-testid={`button-delete-report-${report.id}`}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </Button>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Discussions Tab */}
              <TabsContent value="discussions" className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold">Quarterly Discussions</h2>
                </div>

                {discussionsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : activeDiscussions.length === 0 && allDiscussions.length === 0 ? (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <MessageSquare className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
                      <h3 className="font-semibold text-lg mb-2">No Discussions Yet</h3>
                      <p className="text-muted-foreground text-sm">
                        Start a quarterly discussion from a saved report to collect feedback.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-6">
                    {/* Active Discussions needing action */}
                    {activeDiscussions.filter(d => d.needsAction).length > 0 && (
                      <div>
                        <h3 className="font-medium text-sm text-muted-foreground mb-3 uppercase tracking-wide">
                          Action Required
                        </h3>
                        <div className="grid gap-3">
                          {activeDiscussions.filter(d => d.needsAction).map((discussion) => (
                            <Card key={discussion.id} className="border-blue-200 bg-blue-50/50 dark:bg-blue-950/20" data-testid={`discussion-${discussion.id}`}>
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                                      <MessageSquare className="w-5 h-5 text-blue-600" />
                                    </div>
                                    <div>
                                      <div className="font-semibold">
                                        {discussion.quarter} Discussion with{" "}
                                        {discussion.isInitiator ? discussion.participant?.name : discussion.initiator?.name}
                                      </div>
                                      <div className="text-sm text-muted-foreground flex items-center gap-2">
                                        {getDiscussionStatusBadge(discussion.status)}
                                        <span>•</span>
                                        <span>{discussion.report?.title || "Report"}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <div className="text-right text-xs text-muted-foreground mr-2">
                                      {!discussion.hasSelfAssessment && (
                                        <div className="flex items-center gap-1">
                                          <Circle className="w-3 h-3 text-amber-500" />
                                          Self-assessment needed
                                        </div>
                                      )}
                                      {!discussion.hasOtherAssessment && (
                                        <div className="flex items-center gap-1">
                                          <Circle className="w-3 h-3 text-amber-500" />
                                          {discussion.isInitiator ? "Participant" : "Initiator"} assessment needed
                                        </div>
                                      )}
                                    </div>
                                    <Button
                                      onClick={() => setLocation(`/quarterly-discussion/${discussion.id}`)}
                                      data-testid={`button-respond-${discussion.id}`}
                                    >
                                      Provide Feedback
                                      <ArrowRight className="w-4 h-4 ml-2" />
                                    </Button>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Completed and In-Progress Discussions */}
                    {allDiscussions.filter(d => !d.needsAction || d.status === "completed").length > 0 && (
                      <div>
                        <h3 className="font-medium text-sm text-muted-foreground mb-3 uppercase tracking-wide">
                          All Discussions
                        </h3>
                        <div className="grid gap-3">
                          {allDiscussions.map((discussion) => (
                            <Card key={discussion.id} data-testid={`discussion-history-${discussion.id}`}>
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <Avatar className="w-10 h-10">
                                      <AvatarImage src={(discussion.isInitiator ? discussion.participant : discussion.initiator)?.avatarUrl || undefined} />
                                      <AvatarFallback>
                                        {(discussion.isInitiator ? discussion.participant : discussion.initiator)?.name?.slice(0, 2).toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                    <div>
                                      <div className="font-semibold">
                                        {discussion.quarter} with{" "}
                                        {discussion.isInitiator ? discussion.participant?.name : discussion.initiator?.name}
                                      </div>
                                      <div className="text-sm text-muted-foreground flex items-center gap-2">
                                        {getDiscussionStatusBadge(discussion.status)}
                                        {discussion.completedAt && (
                                          <>
                                            <span>•</span>
                                            <span>Completed {format(new Date(discussion.completedAt), "MMM d, yyyy")}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setLocation(`/quarterly-discussion/${discussion.id}`)}
                                    data-testid={`button-view-discussion-${discussion.id}`}
                                  >
                                    {discussion.status === "completed" ? "View Results" : "Continue"}
                                    <ArrowRight className="w-4 h-4 ml-2" />
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </main>
      </div>

      {/* Save Report Dialog */}
      <Dialog open={showSaveReportDialog} onOpenChange={setShowSaveReportDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save People Analyzer Report</DialogTitle>
            <DialogDescription>
              Save the current analyzer state as a report for future reference and to start quarterly discussions.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Report Title *</label>
              <Input
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="e.g., Q4 2024 Team Review"
                data-testid="input-report-title"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Description (optional)</label>
              <Textarea
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Add any notes about this review..."
                rows={3}
                data-testid="input-report-description"
              />
            </div>
            <div className="text-sm text-muted-foreground">
              This will save {entries.length} people with their current ratings.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveReportDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveReport}
              disabled={!reportTitle.trim() || saveReportMutation.isPending}
              className="bg-orange-500 hover:bg-orange-600"
              data-testid="button-confirm-save-report"
            >
              {saveReportMutation.isPending ? "Saving..." : "Save Report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Start Batch 1-on-1 Discussion Dialog */}
      <Dialog open={showStartDiscussionDialog} onOpenChange={(open) => {
        setShowStartDiscussionDialog(open);
        if (!open) {
          setSelectedReportForDiscussion(null);
          setDiscussionQuarter("");
        }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Start 1-on-1 Discussions</DialogTitle>
            <DialogDescription>
              Create discussions with all team members in this report. Each person will evaluate themselves and you.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {selectedReportForDiscussion && (
              <>
                <div className="p-3 bg-muted rounded-lg">
                  <div className="text-sm font-medium">{selectedReportForDiscussion.title}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {selectedReportForDiscussion.reportData.entries.length} people •{" "}
                    {format(new Date(selectedReportForDiscussion.createdAt), "MMM d, yyyy")}
                  </div>
                </div>
                
                {/* Show who will receive discussions */}
                {(() => {
                  const entriesWithUserId = selectedReportForDiscussion.reportData.entries.filter(
                    (e: any) => e.userId && e.userId !== user?.id
                  );
                  const entriesWithoutUserId = selectedReportForDiscussion.reportData.entries.filter(
                    (e: any) => !e.userId || e.userId === user?.id
                  );
                  
                  return (
                    <div className="space-y-3">
                      {entriesWithUserId.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-green-700 dark:text-green-400 mb-2 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Will receive 1-on-1 ({entriesWithUserId.length})
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {entriesWithUserId.map((entry: any) => (
                              <Badge key={entry.id} variant="secondary" className="bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300">
                                {entry.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {entriesWithoutUserId.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-muted-foreground mb-2 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4" />
                            Not linked to user account ({entriesWithoutUserId.length})
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {entriesWithoutUserId.map((entry: any) => (
                              <Badge key={entry.id} variant="outline" className="text-muted-foreground">
                                {entry.name}
                              </Badge>
                            ))}
                          </div>
                          <div className="text-xs text-muted-foreground mt-2">
                            Re-add these people from the team list to link their accounts.
                          </div>
                        </div>
                      )}
                      
                      {entriesWithUserId.length === 0 && (
                        <div className="p-3 bg-amber-50 dark:bg-amber-950 rounded-lg border border-amber-200 dark:border-amber-800">
                          <div className="text-sm text-amber-700 dark:text-amber-300">
                            No team members with linked accounts found. Re-add people from the team list to enable 1-on-1 discussions.
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
            <div>
              <label className="text-sm font-medium mb-2 block">Quarter *</label>
              <Select value={discussionQuarter} onValueChange={setDiscussionQuarter}>
                <SelectTrigger data-testid="select-discussion-quarter">
                  <SelectValue placeholder="Select quarter..." />
                </SelectTrigger>
                <SelectContent>
                  {getQuarterOptions().map((q) => (
                    <SelectItem key={q} value={q}>
                      {q}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowStartDiscussionDialog(false);
              setSelectedReportForDiscussion(null);
              setDiscussionQuarter("");
            }}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedReportForDiscussion || !discussionQuarter) return;
                batchStartDiscussionMutation.mutate({
                  reportId: selectedReportForDiscussion.id,
                  quarter: discussionQuarter,
                });
              }}
              disabled={
                !discussionQuarter || 
                batchStartDiscussionMutation.isPending ||
                !selectedReportForDiscussion?.reportData.entries.some((e: any) => e.userId && e.userId !== user?.id)
              }
              className="bg-orange-500 hover:bg-orange-600"
              data-testid="button-confirm-start-discussion"
            >
              {batchStartDiscussionMutation.isPending ? "Starting..." : "Start All Discussions"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showAddDialog} onOpenChange={(open) => {
        setShowAddDialog(open);
        if (!open) setSelectedUserIds(new Set());
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add People to Analyzer</DialogTitle>
            <DialogDescription>
              Select team members to add to the People Analyzer
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {availableUsers.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm border rounded-lg">
                All team members have been added
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Select Team Members</label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleSelectAllUsers}
                    className="text-xs h-7"
                    data-testid="button-select-all-users"
                  >
                    {selectedUserIds.size === availableUsers.length ? "Deselect All" : "Select All"}
                  </Button>
                </div>
                <div className="border rounded-lg max-h-64 overflow-y-auto">
                  {availableUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center gap-3 p-3 hover:bg-muted/50 cursor-pointer border-b last:border-b-0"
                      onClick={() => toggleUserSelection(u.id)}
                      data-testid={`user-option-${u.id}`}
                    >
                      <Checkbox
                        checked={selectedUserIds.has(u.id)}
                        onCheckedChange={() => toggleUserSelection(u.id)}
                        onClick={(e) => e.stopPropagation()}
                        data-testid={`checkbox-user-${u.id}`}
                      />
                      <span className="text-sm">{u.name}</span>
                    </div>
                  ))}
                </div>
                {selectedUserIds.size > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {selectedUserIds.size} {selectedUserIds.size === 1 ? 'person' : 'people'} selected
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddPeople}
              disabled={selectedUserIds.size === 0 || addPeopleMutation.isPending}
              className="bg-orange-500 hover:bg-orange-600"
              data-testid="button-confirm-add-person"
            >
              {addPeopleMutation.isPending ? "Adding..." : `Add ${selectedUserIds.size > 0 ? selectedUserIds.size : ''} ${selectedUserIds.size === 1 ? 'Person' : 'People'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Report Dialog */}
      <Dialog open={showEditReportDialog} onOpenChange={(open) => {
        setShowEditReportDialog(open);
        if (!open) {
          setEditingReport(null);
          setEditReportTitle("");
          setEditReportDescription("");
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Report</DialogTitle>
            <DialogDescription>
              Update the report title and description.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Report Title *</label>
              <Input
                value={editReportTitle}
                onChange={(e) => setEditReportTitle(e.target.value)}
                placeholder="e.g., Q4 2024 Team Review"
                data-testid="input-edit-report-title"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Description (optional)</label>
              <Textarea
                value={editReportDescription}
                onChange={(e) => setEditReportDescription(e.target.value)}
                placeholder="Add any notes about this review..."
                rows={3}
                data-testid="input-edit-report-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditReportDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (editingReport) {
                  updateReportMutation.mutate({
                    reportId: editingReport.id,
                    title: editReportTitle,
                    description: editReportDescription,
                  });
                }
              }}
              disabled={!editReportTitle.trim() || updateReportMutation.isPending}
              className="bg-orange-500 hover:bg-orange-600"
              data-testid="button-confirm-edit-report"
            >
              {updateReportMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
