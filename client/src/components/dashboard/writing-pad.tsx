import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PenLine, Save, Check, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function WritingPad() {
  const [isOpen, setIsOpen] = useState(true);
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: savedNote, isLoading } = useQuery<{ content: string; updatedAt: string | null }>({
    queryKey: ["/api/scratch-pad"],
  });

  useEffect(() => {
    if (savedNote?.content !== undefined && content === "") {
      setContent(savedNote.content);
      if (savedNote.updatedAt) {
        setLastSaved(new Date(savedNote.updatedAt));
      }
    }
  }, [savedNote]);

  const saveMutation = useMutation({
    mutationFn: async (noteContent: string) => {
      const response = await apiRequest("POST", "/api/scratch-pad", { content: noteContent });
      return response.json();
    },
    onSuccess: () => {
      setLastSaved(new Date());
      setHasUnsavedChanges(false);
      queryClient.invalidateQueries({ queryKey: ["/api/scratch-pad"] });
    },
    onError: () => {
      toast({
        title: "Failed to save",
        description: "Could not save your notes. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleContentChange = (value: string) => {
    setContent(value);
    setHasUnsavedChanges(true);
  };

  const handleSave = useCallback(() => {
    if (!hasUnsavedChanges) return;
    setIsSaving(true);
    saveMutation.mutate(content);
    setIsSaving(false);
  }, [content, hasUnsavedChanges, saveMutation]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    
    const timer = setTimeout(() => {
      handleSave();
    }, 2000);

    return () => clearTimeout(timer);
  }, [content, hasUnsavedChanges, handleSave]);

  const handleClear = () => {
    setContent("");
    setHasUnsavedChanges(true);
  };

  const formatLastSaved = () => {
    if (!lastSaved) return null;
    const now = new Date();
    const diff = now.getTime() - lastSaved.getTime();
    const minutes = Math.floor(diff / 60000);
    
    if (minutes < 1) return "just now";
    if (minutes === 1) return "1 min ago";
    if (minutes < 60) return `${minutes} mins ago`;
    
    const hours = Math.floor(minutes / 60);
    if (hours === 1) return "1 hour ago";
    if (hours < 24) return `${hours} hours ago`;
    
    return lastSaved.toLocaleDateString();
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="overflow-hidden">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PenLine className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Writing Pad</CardTitle>
                {hasUnsavedChanges && (
                  <Badge variant="outline" className="ml-2 text-xs">
                    Unsaved
                  </Badge>
                )}
              </div>
              {isOpen ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0 space-y-3">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
              </div>
            ) : (
              <>
                <Textarea
                  placeholder="Start writing your notes here..."
                  value={content}
                  onChange={(e) => handleContentChange(e.target.value)}
                  className="min-h-[200px] resize-none text-base leading-relaxed"
                  style={{ touchAction: "manipulation" }}
                />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {saveMutation.isPending ? (
                      <span className="flex items-center gap-1">
                        <div className="animate-spin rounded-full h-3 w-3 border-b border-primary"></div>
                        Saving...
                      </span>
                    ) : lastSaved ? (
                      <span className="flex items-center gap-1">
                        <Check className="h-3 w-3 text-green-500" />
                        Saved {formatLastSaved()}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {content.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleClear}
                        className="h-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={handleSave}
                      disabled={!hasUnsavedChanges || saveMutation.isPending}
                      className="h-8"
                    >
                      <Save className="h-4 w-4 mr-1" />
                      Save
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Auto-saves after 2 seconds of inactivity
                </p>
              </>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
