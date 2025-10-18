import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import Mention from '@tiptap/extension-mention';
import { Button } from '@/components/ui/button';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Heading2,
  Link as LinkIcon,
  AtSign,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect } from 'react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import 'tippy.js/dist/tippy.css';

interface RichTextEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  knowledgeItems?: Array<{ id: string; title: string }>;
  className?: string;
}

const MenuBar = ({ editor }: { editor: Editor | null }) => {
  if (!editor) {
    return null;
  }

  return (
    <div className="border-b border-gray-700 dark:border-gray-700 p-2 flex flex-wrap gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('bold') ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-bold"
      >
        <Bold className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('italic') ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-italic"
      >
        <Italic className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('heading', { level: 2 }) ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-heading"
      >
        <Heading2 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('bulletList') ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-bullet-list"
      >
        <List className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('orderedList') ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-ordered-list"
      >
        <ListOrdered className="h-4 w-4" />
      </Button>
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
        className={cn(
          'h-8 w-8 p-0',
          editor.isActive('link') ? 'bg-gray-700 dark:bg-gray-700' : ''
        )}
        data-testid="button-link"
      >
        <LinkIcon className="h-4 w-4" />
      </Button>
      <div className="flex-1" />
      <div className="flex items-center gap-1 text-xs text-gray-400 dark:text-gray-400">
        <AtSign className="h-3 w-3" />
        <span>Type @ to mention knowledge items</span>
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
        class: 'prose prose-invert max-w-none focus:outline-none min-h-[400px] p-4',
      },
    },
  });

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  return (
    <div className={cn('border border-gray-700 dark:border-gray-700 rounded-md bg-black dark:bg-black', className)}>
      <MenuBar editor={editor} />
      <div className="min-h-[400px]">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
