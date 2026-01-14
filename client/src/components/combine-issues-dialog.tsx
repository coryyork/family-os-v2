import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Issue, Todo } from "../../../shared/schema";
import { Merge, AlertTriangle, CheckCircle2, FileText, MessageSquare, ListTodo } from "lucide-react";

interface CombineIssuesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceIssue: Issue | null;
  issues: Issue[];
  teamId: string;
}

export function CombineIssuesDialog({ 
  open, 
  onOpenChange, 
  sourceIssue, 
  issues,
  teamId 
}: CombineIssuesDialogProps) {
  const { toast } = useToast();
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [step, setStep] = useState<"select" | "confirm">("select");

  const selectedTarget = issues.find(i => i.id === selectedTargetId);

  const { data: sourceTodos } = useQuery<Todo[]>({
    queryKey: ["/api/issues", sourceIssue?.id, "todos"],
    enabled: !!sourceIssue?.id && step === "confirm",
  });

  const { data: sourceComments } = useQuery<any[]>({
    queryKey: ["/api/issues", sourceIssue?.id, "comments"],
    enabled: !!sourceIssue?.id && step === "confirm",
  });

  const mergeIssuesMutation = useMutation({
    mutationFn: async ({ targetId, sourceId }: { targetId: string; sourceId: string }) => {
      const res = await apiRequest("POST", `/api/issues/${targetId}/merge`, { sourceIssueId: sourceId });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Issues Combined",
        description: `Successfully merged "${sourceIssue?.title}" into "${selectedTarget?.title}"`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${teamId}/meeting-data`] });
      handleClose();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to combine issues",
        variant: "destructive",
      });
    },
  });

  const handleClose = () => {
    setSelectedTargetId(null);
    setStep("select");
    onOpenChange(false);
  };

  const handleSelectTarget = (issueId: string) => {
    setSelectedTargetId(issueId);
    setStep("confirm");
  };

  const handleConfirmMerge = () => {
    if (sourceIssue && selectedTargetId) {
      mergeIssuesMutation.mutate({
        targetId: selectedTargetId,
        sourceId: sourceIssue.id,
      });
    }
  };

  const handleBack = () => {
    setStep("select");
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "1": return "Critical";
      case "2": return "High";
      case "3": return "Medium";
      case "4": return "Low";
      case "5": return "Info";
      default: return "Unknown";
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "1": return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
      case "2": return "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200";
      case "3": return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
      case "4": return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200";
      case "5": return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
      default: return "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200";
    }
  };

  const availableIssues = issues.filter(issue => issue.id !== sourceIssue?.id);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Merge className="h-5 w-5" />
            {step === "select" ? "Combine Issues" : "Confirm Merge"}
          </DialogTitle>
          <DialogDescription>
            {step === "select" 
              ? `Select an issue to merge "${sourceIssue?.title}" into. All data will be moved to the target issue.`
              : "Review the merge before confirming. This action cannot be undone."
            }
          </DialogDescription>
        </DialogHeader>

        {step === "select" ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea className="h-[50vh] max-h-[400px]">
              <div className="space-y-2 pr-4">
                {availableIssues.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No other issues available to merge with.
                  </div>
                ) : (
                  availableIssues.map((issue) => (
                    <Card 
                      key={issue.id} 
                      className="cursor-pointer hover:bg-accent transition-colors"
                      onClick={() => handleSelectTarget(issue.id)}
                      data-testid={`combine-target-issue-${issue.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm truncate">{issue.title}</h4>
                            {issue.description && (
                              <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                                {issue.description}
                              </p>
                            )}
                          </div>
                          <Badge className={`text-xs shrink-0 ${getPriorityColor(issue.priority || "3")}`}>
                            {getPriorityLabel(issue.priority || "3")}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-amber-800 dark:text-amber-200">This action cannot be undone</p>
                  <p className="text-amber-700 dark:text-amber-300 mt-1">
                    The source issue will be permanently deleted after merging.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Card className="border-red-200 dark:border-red-800">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2 text-red-600 dark:text-red-400">
                    <span className="text-xs font-medium uppercase">Source (will be deleted)</span>
                  </div>
                  <h4 className="font-medium text-sm">{sourceIssue?.title}</h4>
                  {sourceIssue?.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {sourceIssue.description}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-green-200 dark:border-green-800">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2 text-green-600 dark:text-green-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="text-xs font-medium uppercase">Target (will receive data)</span>
                  </div>
                  <h4 className="font-medium text-sm">{selectedTarget?.title}</h4>
                  {selectedTarget?.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {selectedTarget.description}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="bg-muted/50 rounded-lg p-4">
              <h4 className="font-medium text-sm mb-3">What will be moved:</h4>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <ListTodo className="h-4 w-4 text-muted-foreground" />
                  <span>{sourceTodos?.length || 0} Todos</span>
                </div>
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                  <span>{sourceComments?.length || 0} Comments</span>
                </div>
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span>Description merged</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="mt-4">
          {step === "select" ? (
            <Button variant="outline" onClick={handleClose} data-testid="button-cancel-combine">
              Cancel
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={handleBack} data-testid="button-back-combine">
                Back
              </Button>
              <Button 
                onClick={handleConfirmMerge} 
                disabled={mergeIssuesMutation.isPending}
                className="bg-primary"
                data-testid="button-confirm-combine"
              >
                {mergeIssuesMutation.isPending ? "Merging..." : "Confirm Merge"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
