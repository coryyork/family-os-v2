import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Mic, Search, Loader2, Plus, Star, Calendar as CalendarIcon, Clock } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";

interface Lifelog {
  id: string;
  title: string;
  markdown: string;
  startTime: string;
  endTime: string;
  isStarred: boolean;
  updatedAt: string;
  contents: LifelogContent[];
}

interface LifelogContent {
  type: string;
  content: string;
  startTime: string;
  endTime: string;
  startOffsetMs: number;
  endOffsetMs: number;
  speakerName?: string;
  speakerIdentifier?: string;
  children?: LifelogContent[];
}

interface LifelogsResponse {
  data: {
    lifelogs: Lifelog[];
  };
  meta: {
    lifelogs: {
      nextCursor?: string;
      count: number;
    };
  };
}

interface LifelogDetailResponse {
  data: {
    lifelog: Lifelog;
  };
}

interface ActionItem {
  title: string;
  description?: string;
  suggestedDueDate?: string | null;
  priority?: number;
  assignee?: string | null;
}

interface ExtractTodosResponse {
  lifelogId: string;
  lifelogTitle: string;
  actionItems: ActionItem[];
  count: number;
}

function TranscriptRenderer({ contents }: { contents: LifelogContent[] }) {
  const renderContent = (item: LifelogContent, index: number) => {
    const speakerName = item.speakerName || item.speakerIdentifier || "Unknown";
    const timestamp = item.startTime ? format(new Date(item.startTime), "h:mm a") : "";
    
    return (
      <div key={index} className="mb-3">
        {item.content && (
          <div className="flex gap-3">
            <div className="flex-shrink-0 min-w-0">
              <span className="text-xs text-muted-foreground">{timestamp}</span>
              <span className="font-semibold text-foreground ml-2">
                {speakerName}:
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-foreground break-words">{item.content}</p>
            </div>
          </div>
        )}
        {item.children && item.children.length > 0 && (
          <div className="ml-4">
            {item.children.map((child, childIndex) => renderContent(child, childIndex))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-1">
      {contents.map((item, index) => renderContent(item, index))}
    </div>
  );
}

export default function LimitlessPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLifelog, setSelectedLifelog] = useState<Lifelog | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [isCreatingTodo, setIsCreatingTodo] = useState(false);
  const [loadingLifelogId, setLoadingLifelogId] = useState<string | null>(null);
  const [extractedActionItems, setExtractedActionItems] = useState<ActionItem[]>([]);
  const [isExtractingActions, setIsExtractingActions] = useState(false);

  const safeFormatDate = (dateString: string | undefined, formatString: string, fallback = "N/A") => {
    if (!dateString) return fallback;
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return fallback;
      return format(date, formatString);
    } catch {
      return fallback;
    }
  };

  // Fetch lifelogs
  const { data: lifelogsData, isLoading, error } = useQuery<LifelogsResponse>({
    queryKey: ["/api/limitless/lifelogs", searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      
      const response = await fetch(`/api/limitless/lifelogs?${params.toString()}`, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch lifelogs');
      }
      
      return response.json();
    },
  });

  // Fetch specific lifelog details
  const fetchLifelogDetails = async (id: string) => {
    const response = await fetch(`/api/limitless/lifelogs/${id}`, {
      credentials: 'include',
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to fetch lifelog details');
    }
    
    return response.json();
  };

  // Extract action items from lifelog
  const extractActionItems = async (id: string) => {
    const response = await fetch(`/api/limitless/lifelogs/${id}/extract-todos`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to extract action items');
    }
    
    return response.json();
  };

  // Create todo from lifelog
  const createTodoMutation = useMutation({
    mutationFn: async (data: { title: string; description: string; limitlessLifelogId?: string; teamId: string }) => {
      const res = await apiRequest("POST", "/api/todos", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos"] });
      toast({
        title: "Todo Created",
        description: "Successfully created todo from lifelog.",
      });
      setIsCreatingTodo(false);
      setTodoTitle("");
      setTodoDescription("");
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  const handleLifelogClick = async (lifelog: Lifelog) => {
    // Fetch full details first before opening dialog
    setLoadingLifelogId(lifelog.id);
    setExtractedActionItems([]); // Clear previous action items
    
    try {
      const details: LifelogDetailResponse = await fetchLifelogDetails(lifelog.id);
      setSelectedLifelog(details.data.lifelog);
      setIsDetailsOpen(true);
      
      // Extract action items in background
      setIsExtractingActions(true);
      try {
        const actionItemsData = await extractActionItems(lifelog.id);
        // Normalize response: handle both array and object formats
        const normalizedItems = Array.isArray(actionItemsData) 
          ? actionItemsData 
          : (actionItemsData?.actionItems || []);
        setExtractedActionItems(normalizedItems);
      } catch (actionError) {
        console.error('Error extracting action items:', actionError);
        setExtractedActionItems([]); // Set to empty array on error
        // Don't show error toast - action extraction is optional
      } finally {
        setIsExtractingActions(false);
      }
    } catch (error) {
      console.error('Error fetching lifelog details:', error);
      toast({
        title: "Error",
        description: "Failed to load lifelog details",
        variant: "destructive",
      });
    } finally {
      setLoadingLifelogId(null);
    }
  };

  const handleCreateTodo = () => {
    if (!selectedLifelog) return;
    
    // Pre-fill with lifelog info
    setTodoTitle(selectedLifelog.title);
    setTodoDescription(`From Limitless recording:\n\n${selectedLifelog.markdown.substring(0, 500)}...`);
    
    // Close details dialog before opening todo dialog
    setIsDetailsOpen(false);
    setIsCreatingTodo(true);
  };

  const handleSubmitTodo = () => {
    if (!todoTitle.trim()) {
      toast({
        title: "Error",
        description: "Todo title is required",
        variant: "destructive",
      });
      return;
    }
    
    if (!selectedTeamId) {
      toast({
        title: "Error",
        description: "Please select a team first",
        variant: "destructive",
      });
      return;
    }
    
    createTodoMutation.mutate({
      title: todoTitle,
      description: todoDescription,
      limitlessLifelogId: selectedLifelog?.id,
      teamId: selectedTeamId,
    });
  };

  const lifelogs = lifelogsData?.data?.lifelogs || [];

  return (
    <div className="flex h-screen bg-white dark:bg-black">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange} 
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          user={user || undefined} 
          teams={teams} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
          onNewItem={() => setIsCreatingTodo(true)}
        />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-black dark:text-white">
                  Limitless Lifelogs
                </h1>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                  View and manage your pendant recordings
                </p>
              </div>
              <div className="flex gap-2">
                <Link href="/limitless/chats">
                  <Button variant="outline" data-testid="button-chats">
                    View Chats
                  </Button>
                </Link>
                <Link href="/settings">
                  <Button variant="outline" data-testid="button-settings">
                    Settings
                  </Button>
                </Link>
              </div>
            </div>

            {/* Search */}
            <Card className="bg-gray-50 dark:bg-[#272727] border-gray-200 dark:border-gray-700">
              <CardContent className="pt-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500 dark:text-gray-400" />
                  <Input
                    placeholder="Search your lifelogs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 bg-white dark:bg-black text-black dark:text-white border-gray-300 dark:border-gray-600"
                    data-testid="input-search-lifelogs"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Error State */}
            {error && (
              <Card className="bg-red-900/20 border-red-700/50">
                <CardContent className="pt-6">
                  <p className="text-red-400">
                    {error instanceof Error ? error.message : "Failed to load lifelogs"}
                  </p>
                  <Link href="/settings">
                    <Button className="mt-4" variant="outline">
                      Configure Limitless Settings
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {/* Loading State */}
            {isLoading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-gray-600 dark:text-gray-400" />
              </div>
            )}

            {/* Lifelogs Grid */}
            {!isLoading && !error && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {lifelogs.length === 0 ? (
                  <Card className="col-span-full bg-gray-50 dark:bg-[#272727] border-gray-200 dark:border-gray-700">
                    <CardContent className="pt-6 text-center">
                      <Mic className="h-12 w-12 mx-auto mb-4 text-gray-500 dark:text-gray-400" />
                      <p className="text-gray-600 dark:text-gray-400">
                        {searchQuery ? "No lifelogs found matching your search" : "No lifelogs found"}
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  lifelogs.map((lifelog) => (
                    <Card
                      key={lifelog.id}
                      className="bg-gray-50 dark:bg-[#272727] border-gray-200 dark:border-gray-700 hover:border-gray-400 dark:hover:border-gray-500 transition-colors cursor-pointer relative"
                      onClick={() => handleLifelogClick(lifelog)}
                      data-testid={`card-lifelog-${lifelog.id}`}
                    >
                      {loadingLifelogId === lifelog.id && (
                        <div className="absolute inset-0 bg-white/80 dark:bg-black/50 flex items-center justify-center rounded-lg z-10">
                          <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
                        </div>
                      )}
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <CardTitle className="text-lg line-clamp-2 text-black dark:text-white">
                            {lifelog.title}
                          </CardTitle>
                          {lifelog.isStarred && (
                            <Star className="h-4 w-4 text-yellow-500 dark:text-white fill-yellow-500 dark:fill-white" />
                          )}
                        </div>
                        <CardDescription className="line-clamp-2 text-gray-600 dark:text-gray-400">
                          {lifelog.markdown.substring(0, 100)}...
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-col gap-2 text-xs text-gray-600 dark:text-gray-400">
                          <div className="flex items-center gap-1">
                            <CalendarIcon className="h-3 w-3" />
                            {safeFormatDate(lifelog.startTime, "MMM d, yyyy")}
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {safeFormatDate(lifelog.startTime, "h:mm a")} - {safeFormatDate(lifelog.endTime, "h:mm a")}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* Load More */}
            {lifelogsData?.meta?.lifelogs?.nextCursor && (
              <div className="flex justify-center">
                <Button variant="outline">
                  Load More
                </Button>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Lifelog Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>{selectedLifelog?.title}</span>
              {selectedLifelog?.isStarred && (
                <Star className="h-5 w-5 text-white dark:text-white fill-white dark:fill-white" />
              )}
            </DialogTitle>
            <DialogDescription asChild>
              {selectedLifelog && (
                <div className="flex flex-col gap-1 text-sm">
                  <span className="flex items-center gap-1">
                    <CalendarIcon className="h-3 w-3" />
                    {safeFormatDate(selectedLifelog.startTime, "MMMM d, yyyy")}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {safeFormatDate(selectedLifelog.startTime, "h:mm a")} - {safeFormatDate(selectedLifelog.endTime, "h:mm a")}
                  </span>
                </div>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {/* AI Summary */}
            {selectedLifelog?.markdown && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">AI Summary</h3>
                <div className="bg-muted/50 rounded-lg p-4">
                  <div className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {selectedLifelog.markdown}
                  </div>
                </div>
              </div>
            )}

            {/* Full Transcript */}
            {selectedLifelog?.contents && selectedLifelog.contents.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">Full Transcript</h3>
                <div className="bg-background border border-border rounded-lg p-4 max-h-96 overflow-y-auto">
                  <TranscriptRenderer contents={selectedLifelog.contents} />
                </div>
              </div>
            )}

            {/* Action Items Section */}
            <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
              <h3 className="text-lg font-semibold mb-3">Detected Action Items</h3>
              
              {isExtractingActions && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-gray-600 dark:text-gray-400" />
                  <span className="ml-2 text-sm text-gray-600 dark:text-gray-400">
                    Analyzing conversation for action items...
                  </span>
                </div>
              )}
              
              {!isExtractingActions && (!extractedActionItems || extractedActionItems.length === 0) && (
                <p className="text-sm text-gray-600 dark:text-gray-400 py-4">
                  No action items detected in this conversation.
                </p>
              )}
              
              {!isExtractingActions && extractedActionItems && extractedActionItems.length > 0 && (
                <div className="space-y-3">
                  {extractedActionItems.map((item, index) => (
                    <Card key={index} className="bg-gray-50 dark:bg-[#272727] border-gray-200 dark:border-gray-700">
                      <CardContent className="pt-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-1">
                            <p className="font-medium text-black dark:text-white">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {item.description}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2 mt-2">
                              {item.priority && (
                                <Badge variant="outline" className="text-xs">
                                  Priority {item.priority}
                                </Badge>
                              )}
                              {item.suggestedDueDate && (
                                <Badge variant="outline" className="text-xs">
                                  <CalendarIcon className="h-3 w-3 mr-1" />
                                  {safeFormatDate(item.suggestedDueDate, "MMM d, yyyy")}
                                </Badge>
                              )}
                              {item.assignee && (
                                <Badge variant="outline" className="text-xs">
                                  {item.assignee}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => {
                              setTodoTitle(item.title);
                              setTodoDescription(item.description || `From Limitless recording:\n\n${selectedLifelog?.markdown.substring(0, 500)}...`);
                              setIsDetailsOpen(false);
                              setIsCreatingTodo(true);
                            }}
                            className="bg-black dark:bg-white text-white dark:text-black hover:bg-gray-800 dark:hover:bg-gray-200 flex-shrink-0"
                            data-testid={`button-create-todo-action-${index}`}
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Create
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-4 border-t border-gray-200 dark:border-gray-700">
              <Button
                onClick={handleCreateTodo}
                className="bg-black dark:bg-white text-white dark:text-black hover:bg-gray-800 dark:hover:bg-gray-200"
                data-testid="button-create-todo-from-lifelog"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Custom Todo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Todo Dialog */}
      <Dialog open={isCreatingTodo} onOpenChange={setIsCreatingTodo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Todo from Lifelog</DialogTitle>
            <DialogDescription>
              Create a new todo based on this recording
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label htmlFor="todo-title">Title *</Label>
              <Input
                id="todo-title"
                value={todoTitle}
                onChange={(e) => setTodoTitle(e.target.value)}
                placeholder="Todo title"
                data-testid="input-todo-title"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="todo-description">Description</Label>
              <Textarea
                id="todo-description"
                value={todoDescription}
                onChange={(e) => setTodoDescription(e.target.value)}
                placeholder="Todo description"
                rows={6}
                data-testid="textarea-todo-description"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => setIsCreatingTodo(false)}
                data-testid="button-cancel-todo"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitTodo}
                disabled={createTodoMutation.isPending || !todoTitle.trim()}
                className="bg-black dark:bg-white text-white dark:text-black hover:bg-gray-800 dark:hover:bg-gray-200"
                data-testid="button-submit-todo"
              >
                {createTodoMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Create Todo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
