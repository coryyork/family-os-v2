import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Target, Calendar, TrendingUp, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { InsertVisionMap, VisionMap, Goal } from "@shared/schema";

export default function VisionMapPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedVisionMap, setSelectedVisionMap] = useState<string | null>(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newVisionMapName, setNewVisionMapName] = useState("");
  const [newVisionMapTeamId, setNewVisionMapTeamId] = useState<string | undefined>(undefined);

  // Fetch vision maps for the company
  const { data: visionMaps = [], isLoading: isLoadingVisionMaps } = useQuery<VisionMap[]>({
    queryKey: ["/api/vision-maps"],
  });

  // Fetch quarterly goals for auto-population
  const { data: quarterlyGoals } = useQuery<Record<string, Goal[]>>({
    queryKey: ["/api/vision-maps/quarterly-goals", selectedYear],
  });

  // Create vision map mutation
  const createVisionMapMutation = useMutation({
    mutationFn: async (data: InsertVisionMap): Promise<VisionMap> => {
      const response = await apiRequest("POST", "/api/vision-maps", data);
      const visionMap = await response.json();
      return visionMap as VisionMap;
    },
    onSuccess: (newVisionMap: VisionMap) => {
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps"] });
      setSelectedVisionMap(newVisionMap.id);
      setIsCreateDialogOpen(false);
      setNewVisionMapName("");
      setNewVisionMapTeamId(undefined);
      toast({
        title: "Success",
        description: "Vision map created successfully",
      });
    },
    onError: (error) => {
      console.error("Failed to create vision map:", error);
      toast({
        title: "Error",
        description: "Failed to create vision map",
        variant: "destructive",
      });
    },
  });

  const handleCreateVisionMap = () => {
    if (!newVisionMapName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a name for the vision map",
        variant: "destructive",
      });
      return;
    }

    createVisionMapMutation.mutate({
      name: newVisionMapName.trim(),
      teamId: newVisionMapTeamId || null,
    });
  };

  const currentYear = new Date().getFullYear();
  const years = [currentYear, currentYear + 1, currentYear + 2];

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Page Header */}
          <div className="border-b bg-card px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-card-foreground flex items-center gap-2">
                  <Target className="h-6 w-6" />
                  3-Year Vision Map
                </h1>
                <p className="text-muted-foreground mt-1">
                  Strategic planning and goal alignment across your organization
                </p>
              </div>
              <Button 
                className="flex items-center gap-2" 
                onClick={() => setIsCreateDialogOpen(true)}
                data-testid="button-create-vision-map"
              >
                <Plus className="h-4 w-4" />
                New Vision Map
              </Button>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left Panel - 3-Year Overview */}
            <div className="w-1/2 border-r overflow-y-auto p-6">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              3-Year Strategic Overview
            </h2>
            
            {/* Vision Maps List */}
            {isLoadingVisionMaps ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardHeader className="pb-3">
                      <div className="h-4 bg-muted rounded w-3/4"></div>
                    </CardHeader>
                    <CardContent>
                      <div className="h-3 bg-muted rounded w-1/2"></div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : visionMaps.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Target className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-card-foreground mb-2">
                    No Vision Maps Yet
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    Create your first vision map to start strategic planning
                  </p>
                  <Button 
                    onClick={() => setIsCreateDialogOpen(true)}
                    data-testid="button-create-first-vision-map"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Create Vision Map
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {visionMaps.map((visionMap) => (
                  <Card 
                    key={visionMap.id}
                    className={cn(
                      "cursor-pointer transition-all hover:shadow-md",
                      selectedVisionMap === visionMap.id && "ring-2 ring-primary"
                    )}
                    onClick={() => setSelectedVisionMap(visionMap.id)}
                    data-testid={`vision-map-${visionMap.id}`}
                  >
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base flex items-center justify-between">
                        <span>{visionMap.name}</span>
                        <Badge variant="outline">
                          {visionMap.teamId ? "Team" : "Company"}
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-sm text-muted-foreground">
                        Created {visionMap.createdAt ? new Date(visionMap.createdAt).toLocaleDateString() : 'Unknown'}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Year Selector */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-card-foreground mb-3">Planning Period</h3>
            <div className="flex gap-2">
              {years.map((year) => (
                <Button
                  key={year}
                  variant={selectedYear === year ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedYear(year)}
                  data-testid={`year-${year}`}
                >
                  {year}
                </Button>
              ))}
            </div>
          </div>

          {/* Annual Goals Overview */}
          {selectedVisionMap && (
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-card-foreground">Annual Targets</h3>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {selectedYear}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">MRR Target</Label>
                    <Input placeholder="$0" className="h-8 mt-1" data-testid="input-mrr-target" />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Big Rocks</Label>
                    <Textarea 
                      placeholder="Key strategic initiatives for this year..." 
                      className="min-h-[80px] mt-1"
                      data-testid="textarea-big-rocks"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
            </div>

            {/* Right Panel - Quarterly Planning */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
                  <Zap className="h-5 w-5" />
                  {selectedYear} Quarterly Plan
                </h2>

                {selectedVisionMap ? (
                  <Tabs defaultValue="q1" className="w-full">
                    <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="q1" data-testid="tab-q1">Q1</TabsTrigger>
                  <TabsTrigger value="q2" data-testid="tab-q2">Q2</TabsTrigger>
                  <TabsTrigger value="q3" data-testid="tab-q3">Q3</TabsTrigger>
                  <TabsTrigger value="q4" data-testid="tab-q4">Q4</TabsTrigger>
                </TabsList>

                {["q1", "q2", "q3", "q4"].map((quarter, index) => (
                  <TabsContent key={quarter} value={quarter} className="mt-6">
                    <div className="space-y-6">
                      {/* Quarter Header */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-base">
                            Q{index + 1} {selectedYear} 
                            <span className="text-sm text-muted-foreground ml-2">
                              ({["Jan-Mar", "Apr-Jun", "Jul-Sep", "Oct-Dec"][index]})
                            </span>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div>
                            <Label className="text-sm font-medium">Theme</Label>
                            <Input 
                              placeholder="e.g., Customer Acquisition Focus" 
                              className="mt-1"
                              data-testid={`input-q${index + 1}-theme`}
                            />
                          </div>
                          <div>
                            <Label className="text-sm font-medium">Objectives</Label>
                            <Textarea 
                              placeholder="Key objectives for this quarter..."
                              className="mt-1 min-h-[80px]"
                              data-testid={`textarea-q${index + 1}-objectives`}
                            />
                          </div>
                        </CardContent>
                      </Card>

                      {/* Goal Slots */}
                      <div>
                        <h4 className="text-sm font-medium text-card-foreground mb-3">
                          Goal Slots (5 max per quarter)
                        </h4>
                        <div className="grid gap-3">
                          {[1, 2, 3, 4, 5].map((slot) => (
                            <Card key={slot} className="border-dashed border-2 hover:border-primary transition-colors">
                              <CardContent className="p-4">
                                <div className="text-center text-muted-foreground">
                                  <Target className="h-6 w-6 mx-auto mb-2 opacity-50" />
                                  <div className="text-sm">
                                    Drag a goal here or click to assign
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>

                      {/* Auto-populated Goals */}
                      {quarterlyGoals && quarterlyGoals[`Q${index + 1}`]?.length > 0 && (
                        <div>
                          <h4 className="text-sm font-medium text-card-foreground mb-3 flex items-center gap-2">
                            <Calendar className="h-4 w-4" />
                            Goals Due This Quarter
                          </h4>
                          <div className="space-y-2">
                            {quarterlyGoals[`Q${index + 1}`].map((goal) => (
                              <Card key={goal.id} className="cursor-pointer hover:shadow-sm transition-shadow">
                                <CardContent className="p-3">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <div className="font-medium text-sm">{goal.title}</div>
                                      <div className="text-xs text-muted-foreground">
                                        Due: {goal.dueDate ? new Date(goal.dueDate).toLocaleDateString() : 'No due date'}
                                      </div>
                                    </div>
                                    <Badge variant="outline" className="text-xs">
                                      {goal.status}
                                    </Badge>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </TabsContent>
                ))}
              </Tabs>
            ) : (
              <Card className="text-center py-12">
                <CardContent>
                  <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-card-foreground mb-2">
                    Select a Vision Map
                  </h3>
                  <p className="text-muted-foreground">
                    Choose a vision map from the left panel to view quarterly planning
                  </p>
                </CardContent>
              </Card>
            )}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Create Vision Map Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Vision Map</DialogTitle>
            <DialogDescription>
              Create a strategic vision map to plan and track your organization's goals over the next 3 years.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="vision-map-name">Name</Label>
              <Input
                id="vision-map-name"
                placeholder="e.g., Company 3-Year Vision, Team Growth Plan"
                value={newVisionMapName}
                onChange={(e) => setNewVisionMapName(e.target.value)}
                data-testid="input-vision-map-name"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vision-map-team">Scope</Label>
              <Select
                value={newVisionMapTeamId || "company"}
                onValueChange={(value) => setNewVisionMapTeamId(value === "company" ? undefined : value)}
              >
                <SelectTrigger data-testid="select-vision-map-scope">
                  <SelectValue placeholder="Select scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="company">Company-wide</SelectItem>
                  {teams?.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsCreateDialogOpen(false)}
              data-testid="button-cancel-create"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateVisionMap}
              disabled={createVisionMapMutation.isPending}
              data-testid="button-confirm-create"
            >
              {createVisionMapMutation.isPending ? "Creating..." : "Create Vision Map"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}