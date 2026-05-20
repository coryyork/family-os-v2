import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Target, Sparkles, Pencil } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface Props {
  goalId: string;
  outcome: string | null | undefined;
  canEdit: boolean;
}

export function OutcomeCard({ goalId, outcome, canEdit }: Props) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(outcome || "");

  useEffect(() => {
    setDraft(outcome || "");
  }, [outcome]);

  const saveMutation = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("PATCH", `/api/goals/${goalId}/outcome`, { outcome: text || null });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditing(false);
      toast({ title: "Outcome saved" });
    },
    onError: (e: any) => toast({ title: "Failed to save outcome", description: e?.message, variant: "destructive" }),
  });

  const suggestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/suggest-outcome`, {});
      return res.json();
    },
    onSuccess: (data: { outcome: string }) => {
      setDraft(data.outcome || "");
      setEditing(true);
    },
    onError: (e: any) => toast({ title: "Suggestion failed", description: e?.message, variant: "destructive" }),
  });

  return (
    <Card id="goal-card-outcome" data-testid="card-outcome">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-5 w-5 text-cyan-500" />
            Outcome
          </CardTitle>
          {canEdit && (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => suggestMutation.mutate()}
                disabled={suggestMutation.isPending}
                data-testid="button-suggest-outcome"
              >
                <Sparkles className="h-4 w-4 mr-1" />
                {suggestMutation.isPending ? "Thinking..." : "Suggest"}
              </Button>
              {!editing && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)} data-testid="button-edit-outcome">
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {editing && canEdit ? (
          <div className="space-y-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Describe what success looks like for this goal..."
              rows={4}
              data-testid="textarea-outcome"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft(outcome || "");
                  setEditing(false);
                }}
                data-testid="button-cancel-outcome"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => saveMutation.mutate(draft)}
                disabled={saveMutation.isPending}
                data-testid="button-save-outcome"
              >
                Save
              </Button>
            </div>
          </div>
        ) : outcome ? (
          <p className="text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-200" data-testid="text-outcome">{outcome}</p>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            {canEdit ? "No outcome set. Describe what success looks like." : "No outcome set yet."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
