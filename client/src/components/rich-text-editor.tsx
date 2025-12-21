import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import Mention from '@tiptap/extension-mention';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Heading2,
  Link as LinkIcon,
  AtSign,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import 'tippy.js/dist/tippy.css';

interface RichTextEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  knowledgeItems?: Array<{ id: string; title: string }>;
  className?: string;
}

interface MenuBarProps {
  editor: Editor | null;
  onAiWrite: () => void;
  isAiLoading: boolean;
}

const MenuBar = ({ editor, onAiWrite, isAiLoading }: MenuBarProps) => {
  if (!editor) {
    return null;
  }

  const buttonBaseClass = 'h-8 w-8 p-0 text-gray-300 hover:text-white hover:bg-gray-600 border border-gray-600';
  const buttonActiveClass = 'bg-gray-600 text-white border-gray-500';

  return (
    <div className="border-b border-gray-600 bg-gray-800 p-2 flex flex-wrap gap-1 rounded-t-md">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onAiWrite}
        disabled={isAiLoading}
        className={cn(buttonBaseClass, 'w-auto px-2 gap-1 text-purple-400 hover:text-purple-300 border-purple-500/50 hover:border-purple-400')}
        data-testid="button-ai-write"
        title="AI Write for me"
      >
        {isAiLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        <span className="text-xs">Write</span>
      </Button>
      <div className="w-px h-6 bg-gray-600 mx-1 self-center" />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={cn(buttonBaseClass, editor.isActive('bold') && buttonActiveClass)}
        data-testid="button-bold"
        title="Bold"
      >
        <Bold className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={cn(buttonBaseClass, editor.isActive('italic') && buttonActiveClass)}
        data-testid="button-italic"
        title="Italic"
      >
        <Italic className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        className={cn(buttonBaseClass, editor.isActive('heading', { level: 2 }) && buttonActiveClass)}
        data-testid="button-heading"
        title="Heading"
      >
        <Heading2 className="h-4 w-4" />
      </Button>
      <div className="w-px h-6 bg-gray-600 mx-1 self-center" />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={cn(buttonBaseClass, editor.isActive('bulletList') && buttonActiveClass)}
        data-testid="button-bullet-list"
        title="Bullet List"
      >
        <List className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={cn(buttonBaseClass, editor.isActive('orderedList') && buttonActiveClass)}
        data-testid="button-ordered-list"
        title="Numbered List"
      >
        <ListOrdered className="h-4 w-4" />
      </Button>
      <div className="w-px h-6 bg-gray-600 mx-1 self-center" />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          const url = window.prompt('Enter URL');
          if (url) {
            editor.chain().focus().setLink({ href: url }).run();
          }
        }}
        className={cn(buttonBaseClass, editor.isActive('link') && buttonActiveClass)}
        data-testid="button-link"
        title="Add Link"
      >
        <LinkIcon className="h-4 w-4" />
      </Button>
      <div className="flex-1" />
      <div className="flex items-center gap-1 text-xs text-gray-400">
        <AtSign className="h-3 w-3" />
        <span>Type @ to mention</span>
      </div>
    </div>
  );
};

export function RichTextEditor({
  content,
  onChange,
  placeholder = 'Start typing...',
  knowledgeItems = [],
  className,
}: RichTextEditorProps) {
  const { toast } = useToast();
  const [showAiDialog, setShowAiDialog] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');

  const aiWriteMutation = useMutation({
    mutationFn: async (data: { prompt: string; existingContent?: string }) => {
      const res = await apiRequest('POST', '/api/ai/write', data);
      return res.json();
    },
    onSuccess: (data) => {
      if (editor && data.content) {
        editor.commands.setContent(data.content);
        onChange(data.content);
        toast({
          title: 'Content generated',
          description: 'AI has drafted content for you. Feel free to edit it.',
        });
      }
      setShowAiDialog(false);
      setAiPrompt('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to generate content',
        description: error.message || 'Please try again',
        variant: 'destructive',
      });
    },
  });

  const handleAiWrite = () => {
    setShowAiDialog(true);
  };

  const handleSubmitAiPrompt = () => {
    if (!aiPrompt.trim()) return;
    
    const existingContent = editor?.getText() || '';
    aiWriteMutation.mutate({
      prompt: aiPrompt,
      existingContent: existingContent.trim() || undefined,
    });
  };

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder,
      }),
      Link.configure({
        openOnClick: false,
      }),
      Mention.configure({
        HTMLAttributes: {
          class: 'mention',
        },
        suggestion: {
          items: ({ query }) => {
            return knowledgeItems
              .filter((item) =>
                item.title.toLowerCase().includes(query.toLowerCase())
              )
              .slice(0, 5);
          },
          render: () => {
            let popup: TippyInstance[];
            let component: HTMLElement;

            return {
              onStart: (props: any) => {
                component = document.createElement('div');
                component.className = 'bg-[#272727] dark:bg-[#272727] border border-gray-700 dark:border-gray-700 rounded-md shadow-lg overflow-hidden';

                props.items.forEach((item: any) => {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700 dark:hover:bg-gray-700 text-sm text-white dark:text-white';
                  div.textContent = item.title;
                  div.onclick = () => props.command({ id: item.id, label: item.title });
                  component.appendChild(div);
                });

                if (props.items.length === 0) {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 text-sm text-gray-400 dark:text-gray-400';
                  div.textContent = 'No knowledge items found';
                  component.appendChild(div);
                }

                popup = tippy('body', {
                  getReferenceClientRect: props.clientRect,
                  appendTo: () => document.body,
                  content: component,
                  showOnCreate: true,
                  interactive: true,
                  trigger: 'manual',
                  placement: 'bottom-start',
                });
              },
              onUpdate: (props: any) => {
                if (!component) return;

                component.innerHTML = '';

                props.items.forEach((item: any) => {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700 dark:hover:bg-gray-700 text-sm text-white dark:text-white';
                  div.textContent = item.title;
                  div.onclick = () => props.command({ id: item.id, label: item.title });
                  component.appendChild(div);
                });

                if (props.items.length === 0) {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 text-sm text-gray-400 dark:text-gray-400';
                  div.textContent = 'No knowledge items found';
                  component.appendChild(div);
                }

                popup[0].setProps({
                  getReferenceClientRect: props.clientRect,
                });
              },
              onKeyDown: (props: any) => {
                if (props.event.key === 'Escape') {
                  popup[0].hide();
                  return true;
                }
                return false;
              },
              onExit: () => {
                if (popup) {
                  popup[0].destroy();
                }
              },
            };
          },
        },
      }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'prose prose-invert prose-gray max-w-none focus:outline-none min-h-[280px] p-4 text-gray-100',
      },
    },
  });

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  return (
    <>
      <div className={cn('border border-gray-600 rounded-md bg-gray-900 overflow-hidden', className)}>
        <MenuBar 
          editor={editor} 
          onAiWrite={handleAiWrite}
          isAiLoading={aiWriteMutation.isPending}
        />
        <div className="min-h-[300px] bg-gray-900">
          <EditorContent editor={editor} />
        </div>
      </div>

      <Dialog open={showAiDialog} onOpenChange={setShowAiDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-400" />
              AI Write Assistant
            </DialogTitle>
            <DialogDescription>
              Describe what you'd like me to write. I'll draft content based on your description.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              placeholder="e.g., Write a process for onboarding new employees, including key steps and responsibilities..."
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              className="min-h-[120px]"
              data-testid="textarea-ai-prompt"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowAiDialog(false);
                setAiPrompt('');
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmitAiPrompt}
              disabled={!aiPrompt.trim() || aiWriteMutation.isPending}
              className="gap-2"
              data-testid="button-generate-content"
            >
              {aiWriteMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
