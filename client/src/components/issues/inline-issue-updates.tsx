import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Send, MessageSquare, Loader2 } from "lucide-react";
import { format } from "date-fns";

interface InlineUpdate {
  id: string;
  content: string;
  createdAt: string;
  createdBy?: { id: string; name: string; email?: string; photoUrl?: string | null } | null;
}

interface InlineIssueUpdatesProps {
  issueId: string;
  issuesQueryKey: any[];
}

export function InlineIssueUpdates({ issueId, issuesQueryKey }: InlineIssueUpdatesProps) {
  const { toast } = useToast();
  const [content, setContent] = useState("");

  const { data: updates = [], isLoading } = useQuery<InlineUpdate[]>({
    queryKey: ["/api/issues", issueId, "updates"],
  });

  const postMutation = useMutation({
    mutationFn: async (text: string) => {
      return apiRequest("POST", `/api/issues/${issueId}/updates`, { content: text });
    },
    onSuccess: () => {
      setContent("");
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "updates"] });
      queryClient.invalidateQueries({ queryKey: issuesQueryKey });
      toast({ title: "Update posted" });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to post update",
        description: error?.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const handlePost = () => {
    const trimmed = content.trim();
    if (!trimmed) return;
    postMutation.mutate(trimmed);
  };

  const sorted = [...updates].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  return (
    <div
      className="mt-2 mb-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-3"
      data-testid={`inline-updates-${issueId}`}
    >
      {isLoading ? (
        <div className="space-y-2">
          <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse w-3/4" />
          <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse w-1/2" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <MessageSquare className="h-3 w-3" />
          No updates yet — be the first to post one below.
        </div>
      ) : (
        <ul className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {sorted.map((u) => (
            <li key={u.id} className="flex items-start gap-2" data-testid={`inline-update-${u.id}`}>
              <Avatar className="h-6 w-6 flex-shrink-0">
                <AvatarImage src={(u.createdBy as any)?.photoUrl || undefined} />
                <AvatarFallback className="text-[10px]">
                  {u.createdBy?.name?.slice(0, 2).toUpperCase() || "??"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xs font-medium text-foreground">
                    {u.createdBy?.name || "Unknown"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {format(new Date(u.createdAt), "MMM d, yyyy h:mm a")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {u.content}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2">
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Post a quick update..."
          rows={2}
          className="text-sm resize-none"
          disabled={postMutation.isPending}
          data-testid={`inline-update-input-${issueId}`}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handlePost();
            }
          }}
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={handlePost}
            disabled={postMutation.isPending || !content.trim()}
            data-testid={`inline-update-submit-${issueId}`}
          >
            {postMutation.isPending ? (
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            ) : (
              <Send className="h-3 w-3 mr-1" />
            )}
            Post
          </Button>
        </div>
      </div>
    </div>
  );
}
