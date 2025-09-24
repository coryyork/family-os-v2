import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BarChart3, Edit2, Check, X, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import type { ScorecardLineItem, ScorecardEntry } from "@shared/schema";

interface ExtendedScorecardLineItem extends ScorecardLineItem {
  latestEntry?: ScorecardEntry & {
    value: string;
    periodStart: Date;
    periodEnd: Date;
  };
}

export default function ScorecardMetricsDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [editingMetric, setEditingMetric] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");

  // Fetch user's scorecard line items with latest entries
  const { data: metrics = [], isLoading } = useQuery<ExtendedScorecardLineItem[]>({
    queryKey: [`/api/users/${user?.id}/scorecard-line-items`],
    enabled: !!user?.id,
  });

  // Update scorecard entry mutation
  const updateEntryMutation = useMutation({
    mutationFn: async (data: { lineItemId: string; value: string; notes?: string }) => {
      const now = new Date();
      const response = await apiRequest("POST", "/api/scorecard-entries", {
        lineItemId: data.lineItemId,
        value: data.value,
        notes: data.notes || "",
        periodStart: now,
        periodEnd: now,
      });
      return response.json();
    },
    onSuccess: () => {
      if (user?.id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}/scorecard-line-items`] });
      }
      toast({
        title: "Success",
        description: "Metric updated successfully",
      });
      setEditingMetric(null);
      setEditValue("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: `Failed to update metric: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const handleStartEdit = (metric: ExtendedScorecardLineItem) => {
    setEditingMetric(metric.id);
    setEditValue(metric.latestEntry?.value || "");
  };

  const handleSaveEdit = (lineItemId: string) => {
    if (editValue.trim()) {
      updateEntryMutation.mutate({
        lineItemId,
        value: editValue.trim(),
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingMetric(null);
    setEditValue("");
  };

  const getUnitDisplay = (unitType: string) => {
    switch (unitType) {
      case 'percentage': return '%';
      case 'currency': return '$';
      case 'number': return '';
      default: return '';
    }
  };

  const getPeriodDisplay = (period: string) => {
    switch (period) {
      case 'daily': return 'Daily';
      case 'weekly': return 'Weekly';
      case 'monthly': return 'Monthly';
      case 'quarterly': return 'Quarterly';
      case 'yearly': return 'Yearly';
      default: return period;
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            My Scorecard Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            Loading metrics...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (metrics.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            My Scorecard Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <TrendingUp className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No scorecard metrics found</p>
            <p className="text-sm">Create scorecard line items to track your metrics</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          My Scorecard Metrics
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {metrics.map((metric) => (
            <div 
              key={metric.id} 
              className="border rounded-lg p-4 hover:shadow-md transition-shadow"
              data-testid={`metric-card-${metric.id}`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-sm truncate" title={metric.title}>
                      {metric.title}
                    </h4>
                    {metric.description && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {metric.description}
                      </p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-xs flex-shrink-0 ml-2">
                    {getPeriodDisplay(metric.periodInterval)}
                  </Badge>
                </div>

                <div className="space-y-2">
                  {editingMetric === metric.id ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 relative">
                        <Input
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          placeholder="Enter value"
                          className="text-lg font-bold pr-8"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleSaveEdit(metric.id);
                            } else if (e.key === 'Escape') {
                              handleCancelEdit();
                            }
                          }}
                          data-testid={`input-metric-${metric.id}`}
                        />
                        {getUnitDisplay(metric.unitType) && (
                          <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">
                            {getUnitDisplay(metric.unitType) || ""}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleSaveEdit(metric.id)}
                          disabled={updateEntryMutation.isPending}
                          data-testid={`button-save-metric-${metric.id}`}
                        >
                          <Check className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleCancelEdit}
                          disabled={updateEntryMutation.isPending}
                          data-testid={`button-cancel-metric-${metric.id}`}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-foreground">
                          {metric.latestEntry?.value || "--"}
                        </span>
                        {getUnitDisplay(metric.unitType) && (
                          <span className="text-sm text-muted-foreground">
                            {getUnitDisplay(metric.unitType) || ""}
                          </span>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleStartEdit(metric)}
                        data-testid={`button-edit-metric-${metric.id}`}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}

                  {metric.showGoal && metric.goalValue && (
                    <div className="text-xs text-muted-foreground">
                      Goal: {metric.goalValue}{getUnitDisplay(metric.unitType) || ""}
                    </div>
                  )}

                  {metric.latestEntry?.periodStart && (
                    <div className="text-xs text-muted-foreground">
                      Updated {formatDistanceToNow(new Date(metric.latestEntry.periodStart), { addSuffix: true })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}