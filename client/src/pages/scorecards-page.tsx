import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ClipboardList, Plus, Eye, Trash2, Settings, BarChart3 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

export default function ScorecardsPage() {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [quickScorecardName, setQuickScorecardName] = useState("");
  const [quickScorecardPeriod, setQuickScorecardPeriod] = useState("weekly");

  const periodOptions = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" },
    { value: "annual", label: "Annual" },
  ];

  const getPeriodColor = (period: string) => {
    const colors = {
      daily: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
      weekly: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300", 
      monthly: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
      quarterly: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
      annual: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
    };
    return colors[period as keyof typeof colors] || colors.weekly;
  };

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
          onNewItem={() => console.log("New item clicked")} 
          teams={teams || []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
          user={user || undefined}
        />
        
        <main className="flex-1 overflow-y-auto">
          {!selectedTeamId ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <ClipboardList className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
                <p className="text-muted-foreground">Choose a team from the sidebar to manage scorecards</p>
              </div>
            </div>
          ) : (
            <div className="space-y-6 p-4 md:p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <ClipboardList className="h-8 w-8 text-primary" />
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight">Scorecards</h1>
                    <p className="text-muted-foreground">Track metrics and performance over time</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={() => setLocation("/scorecards/line-items")}
                    variant="outline"
                    data-testid="button-manage-line-items"
                  >
                    <Settings className="h-4 w-4 mr-2" />
                    Manage Line Items
                  </Button>
                  <Button
                    onClick={() => setShowCreateCard(!showCreateCard)}
                    data-testid="button-toggle-create-scorecard"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    {showCreateCard ? "Cancel" : "New Scorecard"}
                  </Button>
                </div>
              </div>

              {/* Quick Create Scorecard */}
              {showCreateCard && (
                <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/10">
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center space-x-2 text-muted-foreground">
                        <Plus className="h-4 w-4" />
                        <span className="text-sm font-medium">Quick Scorecard</span>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <Input
                            placeholder="Scorecard name..."
                            value={quickScorecardName}
                            onChange={(e) => setQuickScorecardName(e.target.value)}
                            data-testid="input-quick-scorecard-name"
                            onKeyPress={(e) => {
                              if (e.key === 'Enter') {
                                // TODO: Handle create scorecard
                                console.log('Create scorecard:', quickScorecardName, quickScorecardPeriod);
                              }
                            }}
                          />
                        </div>
                        
                        <Select value={quickScorecardPeriod} onValueChange={setQuickScorecardPeriod}>
                          <SelectTrigger data-testid="select-quick-scorecard-period">
                            <SelectValue placeholder="Period" />
                          </SelectTrigger>
                          <SelectContent>
                            {periodOptions.map(option => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex justify-end">
                        <Button 
                          onClick={() => {
                            // TODO: Handle create scorecard
                            console.log('Create scorecard:', quickScorecardName, quickScorecardPeriod);
                          }}
                          disabled={!quickScorecardName.trim()}
                          data-testid="button-create-scorecard"
                          className="min-w-24"
                        >
                          Create Scorecard
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Scorecards List */}
              <div className="space-y-4">
                {/* Placeholder for now - will be replaced with actual data */}
                <div className="text-center py-12">
                  <BarChart3 className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-muted-foreground">No scorecards yet</h3>
                  <p className="text-sm text-muted-foreground">
                    Create your first scorecard to start tracking team metrics.
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}