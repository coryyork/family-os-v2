import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { InsertVisionMap, VisionMap } from "@shared/schema";

export default function VisionMapPage() {
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const { toast } = useToast();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newVisionMapName, setNewVisionMapName] = useState("");
  const [newVisionMapTeamId, setNewVisionMapTeamId] = useState<string | undefined>(undefined);

  const { data: visionMaps = [], isLoading: isLoadingVisionMaps } = useQuery<VisionMap[]>({
    queryKey: ["/api/vision-maps"],
  });

  const currentYear = new Date().getFullYear();
  const { data: quarterlyGoals = {} } = useQuery<{
    Q1: Array<{ id: string; title: string; dueDate: string; status: string }>;
    Q2: Array<{ id: string; title: string; dueDate: string; status: string }>;
    Q3: Array<{ id: string; title: string; dueDate: string; status: string }>;
    Q4: Array<{ id: string; title: string; dueDate: string; status: string }>;
  }>({
    queryKey: ["/api/vision-maps/quarterly-goals", currentYear],
  });

  const createVisionMapMutation = useMutation({
    mutationFn: async (data: InsertVisionMap) => {
      return apiRequest("/api/vision-maps", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/vision-maps"] });
      setIsCreateDialogOpen(false);
      setNewVisionMapName("");
      setNewVisionMapTeamId(undefined);
      toast({
        title: "Success",
        description: "Vision map created successfully",
      });
    },
    onError: () => {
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

  const currentDate = new Date().toLocaleDateString();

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
        
        <main className="flex-1 overflow-y-auto bg-white">
          {/* Vision Map Template */}
          <div className="max-w-[1200px] mx-auto p-8 space-y-12">
            
            {/* 3 Year Vision Map Section */}
            <div className="border border-gray-300 bg-white shadow-sm">
              {/* Header */}
              <div className="border-b border-gray-300 p-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">3 Year Vision Map</h1>
                    <p className="text-sm text-gray-600 max-w-md">
                      Technology strategy, you need to be clear on where you want to be in 3 years and work backwards 
                      from that goal to identify the big priorities that will get you there each year.
                    </p>
                  </div>
                  <div className="flex gap-4">
                    <div className="text-right">
                      <label className="text-sm font-medium text-gray-700">Name:</label>
                      <input 
                        type="text" 
                        className="ml-2 border-b border-gray-300 bg-transparent text-sm w-32 focus:outline-none focus:border-gray-500"
                        placeholder=""
                      />
                    </div>
                    <div className="text-right">
                      <label className="text-sm font-medium text-gray-700">Date:</label>
                      <input 
                        type="text" 
                        className="ml-2 border-b border-gray-300 bg-transparent text-sm w-24 focus:outline-none focus:border-gray-500"
                        defaultValue={currentDate}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="p-4">
                <div className="flex">
                  {/* Left Strategy Examples */}
                  <div className="w-48 pr-4">
                    <h3 className="text-sm font-semibold text-gray-700 mb-2 italic">Ex. Strategies</h3>
                    <div className="text-sm text-gray-600 space-y-1 italic">
                      <div>Product</div>
                      <div>Marketing</div>
                      <div>Sales</div>
                      <div>Partners</div>
                      <div>Retention</div>
                      <div>Key Hires</div>
                      <div>Etc...</div>
                    </div>
                  </div>

                  {/* Main Grid */}
                  <div className="flex-1">
                    <div className="grid grid-cols-4 gap-0 border border-gray-300">
                      {/* Column Headers */}
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Today</div>
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Y1</div>
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Y2</div>
                      <div className="bg-gray-50 p-3 text-center font-medium text-sm">Y3</div>

                      {/* Column Content */}
                      {["Today", "Y1", "Y2", "Y3"].map((period, index) => (
                        <div key={period} className={`p-4 min-h-[300px] ${index < 3 ? 'border-r border-gray-300' : ''}`}>
                          {/* MRR Field */}
                          <div className="mb-6">
                            <label className="text-xs font-medium text-gray-600">MRR: $</label>
                            <input 
                              type="text" 
                              className="w-full border-b border-gray-300 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500"
                            />
                          </div>

                          {/* Goal Slots */}
                          <div className="space-y-6">
                            {[1, 2, 3].map((slot) => (
                              <div key={slot}>
                                <div className="text-sm font-medium text-gray-700 mb-2">{slot}.</div>
                                <textarea 
                                  className="w-full border border-gray-200 rounded p-2 text-sm min-h-[80px] focus:outline-none focus:border-gray-400 resize-none"
                                  placeholder=""
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="mt-6 text-right">
                  <span className="text-sm text-gray-500">SaaS Academy</span>
                </div>
              </div>
            </div>

            {/* 1 Year Strategic Plan Section */}
            <div className="border border-gray-300 bg-white shadow-sm">
              {/* Header */}
              <div className="border-b border-gray-300 p-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">1 Year Strategic Plan</h1>
                    <p className="text-sm text-gray-600 max-w-md">
                      See the quarterly detail view - this is where annual [MRR] and where you'd like
                      to be in a year, then fill in each quarterly goal. Then outline the 3 strategies per quarter and set the # of
                      hires and budget required to execute on those strategies.
                    </p>
                  </div>
                  <div className="flex gap-4">
                    <div className="text-right">
                      <label className="text-sm font-medium text-gray-700">Name:</label>
                      <input 
                        type="text" 
                        className="ml-2 border-b border-gray-300 bg-transparent text-sm w-32 focus:outline-none focus:border-gray-500"
                        placeholder=""
                      />
                    </div>
                    <div className="text-right">
                      <label className="text-sm font-medium text-gray-700">Date:</label>
                      <input 
                        type="text" 
                        className="ml-2 border-b border-gray-300 bg-transparent text-sm w-24 focus:outline-none focus:border-gray-500"
                        defaultValue={currentDate}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="p-4">
                <div className="flex">
                  {/* Left Strategy Examples */}
                  <div className="w-48 pr-4">
                    <h3 className="text-sm font-semibold text-gray-700 mb-2 italic">Ex. Strategies</h3>
                    <div className="text-sm text-gray-600 space-y-1 italic">
                      <div>Product</div>
                      <div>Marketing</div>
                      <div>Sales</div>
                      <div>Partners</div>
                      <div>Retention</div>
                      <div>Etc...</div>
                    </div>
                  </div>

                  {/* Main Grid */}
                  <div className="flex-1">
                    <div className="grid grid-cols-4 gap-0 border border-gray-300">
                      {/* Column Headers */}
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Q1</div>
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Q2</div>
                      <div className="bg-gray-50 p-3 border-r border-gray-300 text-center font-medium text-sm">Q3</div>
                      <div className="bg-gray-50 p-3 text-center font-medium text-sm">Q4</div>

                      {/* Column Content */}
                      {["Q1", "Q2", "Q3", "Q4"].map((quarter, index) => (
                        <div key={quarter} className={`p-4 min-h-[400px] ${index < 3 ? 'border-r border-gray-300' : ''}`}>
                          {/* MRR, Hires, Budget Fields */}
                          <div className="space-y-3 mb-6">
                            <div>
                              <label className="text-xs font-medium text-gray-600">MRR: $</label>
                              <input 
                                type="text" 
                                className="w-full border-b border-gray-300 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-gray-600">Hires:</label>
                              <input 
                                type="text" 
                                className="w-full border-b border-gray-300 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-gray-600">Budget:</label>
                              <input 
                                type="text" 
                                className="w-full border-b border-gray-300 bg-transparent text-sm mt-1 focus:outline-none focus:border-gray-500"
                              />
                            </div>
                          </div>

                          {/* Company Rocks (Goals) */}
                          <div className="space-y-4">
                            <div className="text-sm font-semibold text-gray-700 mb-3">Company Rocks:</div>
                            {(quarterlyGoals[quarter as keyof typeof quarterlyGoals] || []).map((goal, index) => (
                              <div key={goal.id} className="p-3 bg-blue-50 border border-blue-200 rounded">
                                <div className="text-sm font-medium text-gray-800 mb-1">{index + 1}. {goal.title}</div>
                                <div className="text-xs text-gray-600">
                                  Due: {new Date(goal.dueDate).toLocaleDateString()}
                                </div>
                                <div className={`text-xs px-2 py-1 rounded mt-2 inline-block ${
                                  goal.status === 'completed' ? 'bg-green-100 text-green-700' :
                                  goal.status === 'in_progress' ? 'bg-yellow-100 text-yellow-700' :
                                  'bg-gray-100 text-gray-700'
                                }`}>
                                  {goal.status.replace('_', ' ').toUpperCase()}
                                </div>
                              </div>
                            ))}
                            {(quarterlyGoals[quarter as keyof typeof quarterlyGoals] || []).length === 0 && (
                              <div className="text-sm text-gray-500 italic">No company rocks assigned to this quarter</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex justify-center gap-4 print:hidden">
              <Button 
                variant="outline"
                onClick={() => setIsCreateDialogOpen(true)}
                data-testid="button-create-vision-map"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Vision Map
              </Button>
              <Button>
                Save Changes
              </Button>
              <Button variant="outline">
                Print
              </Button>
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