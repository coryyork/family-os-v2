import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, ImageIcon, Sparkles, Wand2, X, Download } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Todo } from "@shared/schema";

interface TodoImageGeneratorProps {
  todo: Todo & { goalTitle?: string; goalDescription?: string };
  onImageGenerated?: (imageUrl: string) => void;
}

export function TodoImageGenerator({ todo, onImageGenerated }: TodoImageGeneratorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [generatedImage, setGeneratedImage] = useState<string | null>(todo.generatedImageUrl || null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const generateImageMutation = useMutation({
    mutationFn: async (prompt?: string) => {
      const response = await apiRequest("POST", `/api/todos/${todo.id}/generate-image`, {
        customPrompt: prompt || undefined,
      });
      return response.json();
    },
    onSuccess: (data) => {
      setGeneratedImage(data.imageUrl);
      queryClient.invalidateQueries({ queryKey: ['/api/todos', todo.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
      toast({
        title: "Image generated!",
        description: "Your AI image has been created and saved to this todo.",
      });
      onImageGenerated?.(data.imageUrl);
    },
    onError: (error: any) => {
      toast({
        title: "Failed to generate image",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const handleGenerateWithContext = () => {
    generateImageMutation.mutate(undefined);
  };

  const handleGenerateWithPrompt = () => {
    if (!customPrompt.trim()) {
      toast({
        title: "Please enter a prompt",
        description: "Write what you'd like to see in the image",
        variant: "destructive",
      });
      return;
    }
    generateImageMutation.mutate(customPrompt.trim());
  };

  const handleDownload = () => {
    if (!generatedImage) return;
    
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `todo-${todo.id}-image.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const contextPreview = [
    todo.title,
    todo.description,
    (todo as any).goalTitle ? `Goal: ${(todo as any).goalTitle}` : null,
  ].filter(Boolean).join("\n");

  return (
    <div className="space-y-4">
      {/* Display existing generated image */}
      {generatedImage && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-500" />
                AI Generated Image
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDownload}
                  className="h-8 w-8 p-0"
                  title="Download image"
                  data-testid="button-download-image"
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Dialog open={isOpen} onOpenChange={setIsOpen}>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      data-testid="button-regenerate-image"
                    >
                      <Wand2 className="h-3 w-3 mr-1" />
                      Regenerate
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-purple-500" />
                        Generate AI Image
                      </DialogTitle>
                      <DialogDescription>
                        Create an AI-powered image for this todo using Nano Banana (Gemini 2.5 Flash Image)
                      </DialogDescription>
                    </DialogHeader>
                    <GeneratorContent 
                      contextPreview={contextPreview}
                      customPrompt={customPrompt}
                      setCustomPrompt={setCustomPrompt}
                      handleGenerateWithContext={handleGenerateWithContext}
                      handleGenerateWithPrompt={handleGenerateWithPrompt}
                      isPending={generateImageMutation.isPending}
                    />
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="relative rounded-lg overflow-hidden bg-muted">
              <img
                src={generatedImage}
                alt="AI generated visualization for todo"
                className="w-full h-auto max-h-[400px] object-contain"
                data-testid="img-generated-todo"
              />
            </div>
            {todo.generatedImagePrompt && (
              <p className="text-xs text-muted-foreground mt-2 italic line-clamp-2" title={todo.generatedImagePrompt}>
                Prompt: {todo.generatedImagePrompt}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Generate button when no image exists */}
      {!generatedImage && (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              className="w-full gap-2 border-dashed border-2 py-6 hover:border-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/20 transition-all"
              data-testid="button-open-image-generator"
            >
              <ImageIcon className="h-5 w-5 text-purple-500" />
              <span>Generate AI Image</span>
              <Sparkles className="h-4 w-4 text-purple-400" />
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-500" />
                Generate AI Image
              </DialogTitle>
              <DialogDescription>
                Create an AI-powered image for this todo using Nano Banana (Gemini 2.5 Flash Image)
              </DialogDescription>
            </DialogHeader>
            <GeneratorContent 
              contextPreview={contextPreview}
              customPrompt={customPrompt}
              setCustomPrompt={setCustomPrompt}
              handleGenerateWithContext={handleGenerateWithContext}
              handleGenerateWithPrompt={handleGenerateWithPrompt}
              isPending={generateImageMutation.isPending}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function GeneratorContent({
  contextPreview,
  customPrompt,
  setCustomPrompt,
  handleGenerateWithContext,
  handleGenerateWithPrompt,
  isPending,
}: {
  contextPreview: string;
  customPrompt: string;
  setCustomPrompt: (value: string) => void;
  handleGenerateWithContext: () => void;
  handleGenerateWithPrompt: () => void;
  isPending: boolean;
}) {
  return (
    <div className="space-y-4 mt-4">
      {/* Auto-generate from context */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Generate from todo context</h4>
        <div className="bg-muted/50 rounded-md p-3 text-sm text-muted-foreground">
          <p className="whitespace-pre-wrap line-clamp-4">{contextPreview || "No context available"}</p>
        </div>
        <Button
          onClick={handleGenerateWithContext}
          disabled={isPending}
          className="w-full gap-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
          data-testid="button-generate-from-context"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              Auto-Generate from Context
            </>
          )}
        </Button>
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">or</span>
        </div>
      </div>

      {/* Custom prompt */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Use a custom prompt</h4>
        <Textarea
          placeholder="Describe the image you want to generate..."
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          className="min-h-[100px] resize-none"
          data-testid="textarea-custom-prompt"
        />
        <Button
          onClick={handleGenerateWithPrompt}
          disabled={isPending || !customPrompt.trim()}
          variant="outline"
          className="w-full gap-2"
          data-testid="button-generate-custom"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <ImageIcon className="h-4 w-4" />
              Generate with Custom Prompt
            </>
          )}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Powered by Nano Banana (Gemini 2.5 Flash Image) via Replit AI Integrations
      </p>
    </div>
  );
}

// Compact version for todo cards
export function TodoImageThumbnail({ imageUrl, prompt }: { imageUrl?: string | null; prompt?: string | null }) {
  if (!imageUrl) return null;

  return (
    <div className="relative rounded-md overflow-hidden bg-muted aspect-video">
      <img
        src={imageUrl}
        alt="AI generated"
        className="w-full h-full object-cover"
        title={prompt || "AI generated image"}
        data-testid="img-todo-thumbnail"
      />
      <div className="absolute top-1 right-1">
        <div className="bg-purple-500/80 rounded px-1 py-0.5">
          <Sparkles className="h-3 w-3 text-white" />
        </div>
      </div>
    </div>
  );
}
