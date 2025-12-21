import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import Mention from '@tiptap/extension-mention';
import { Node, mergeAttributes } from '@tiptap/core';
import { Button } from '@/components/ui/button';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Heading2,
  Link as LinkIcon,
  AtSign,
  Video,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect } from 'react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import 'tippy.js/dist/tippy.css';

// Custom Video extension for TipTap
const VideoEmbed = Node.create({
  name: 'videoEmbed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      src: {
        default: null,
      },
      type: {
        default: 'iframe', // 'iframe' for YouTube/Vimeo, 'video' for direct URLs
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-video-embed]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const { src, type } = HTMLAttributes;
    
    if (type === 'video') {
      return ['div', { 'data-video-embed': '', class: 'video-embed-wrapper my-4' },
        ['video', mergeAttributes({ 
          src, 
          controls: true, 
          class: 'w-full max-w-2xl rounded-lg',
          style: 'max-height: 400px;'
        })]
      ];
    }
    
    return ['div', { 'data-video-embed': '', class: 'video-embed-wrapper my-4' },
      ['iframe', mergeAttributes({
        src,
        frameborder: '0',
        allowfullscreen: 'true',
        allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
        class: 'w-full aspect-video max-w-2xl rounded-lg',
      })]
    ];
  },

  addCommands() {
    return {
      setVideoEmbed: (options: { src: string; type?: string }) => ({ commands }: any) => {
        return commands.insertContent({
          type: this.name,
          attrs: options,
        });
      },
    };
  },
});

// Helper function to convert video URLs to embed URLs
function getEmbedUrl(url: string): { src: string; type: 'iframe' | 'video' } | null {
  // YouTube
  const youtubeMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (youtubeMatch) {
    return { src: `https://www.youtube.com/embed/${youtubeMatch[1]}`, type: 'iframe' };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return { src: `https://player.vimeo.com/video/${vimeoMatch[1]}`, type: 'iframe' };
  }

  // Loom
  const loomMatch = url.match(/loom\.com\/share\/([a-zA-Z0-9]+)/);
  if (loomMatch) {
    return { src: `https://www.loom.com/embed/${loomMatch[1]}`, type: 'iframe' };
  }

  // Direct video file URLs
  if (url.match(/\.(mp4|webm|ogg)(\?.*)?$/i)) {
    return { src: url, type: 'video' };
  }

  // Generic iframe embed (for other video services)
  if (url.startsWith('http')) {
    return { src: url, type: 'iframe' };
  }

  return null;
}

interface MentionItem {
  id: string;
  title: string;
  type: 'knowledge' | 'process';
}

interface RichTextEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  knowledgeItems?: Array<{ id: string; title: string }>;
  processMaps?: Array<{ id: string; name: string }>;
  className?: string;
}

const MenuBar = ({ editor }: { editor: Editor | null }) => {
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
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          const url = window.prompt('Enter video URL (YouTube, Vimeo, Loom, or direct video link)');
          if (url) {
            const embedData = getEmbedUrl(url);
            if (embedData) {
              (editor.commands as any).setVideoEmbed(embedData);
            } else {
              alert('Invalid video URL. Please enter a valid YouTube, Vimeo, Loom, or direct video URL.');
            }
          }
        }}
        className={buttonBaseClass}
        data-testid="button-video"
        title="Add Video"
      >
        <Video className="h-4 w-4" />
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
  processMaps = [],
  className,
}: RichTextEditorProps) {
  // Combine knowledge items and process maps into a single list for mentions
  const allMentionItems: MentionItem[] = [
    ...knowledgeItems.map(item => ({ id: item.id, title: item.title, type: 'knowledge' as const })),
    ...processMaps.map(pm => ({ id: pm.id, title: pm.name, type: 'process' as const })),
  ];

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder,
      }),
      Link.configure({
        openOnClick: false,
      }),
      VideoEmbed,
      Mention.configure({
        HTMLAttributes: {
          class: 'mention',
        },
        suggestion: {
          items: ({ query }) => {
            return allMentionItems
              .filter((item) =>
                item.title.toLowerCase().includes(query.toLowerCase())
              )
              .slice(0, 8);
          },
          render: () => {
            let popup: TippyInstance[];
            let component: HTMLElement;

            const renderItems = (items: MentionItem[], command: (item: { id: string; label: string; type: string }) => void) => {
              // Group items by type
              const knowledgeItems = items.filter(i => i.type === 'knowledge');
              const processItems = items.filter(i => i.type === 'process');
              
              if (knowledgeItems.length > 0) {
                const header = document.createElement('div');
                header.className = 'px-3 py-1 text-xs text-gray-500 bg-gray-800 border-b border-gray-700';
                header.textContent = 'Knowledge Items';
                component.appendChild(header);
                
                knowledgeItems.forEach((item) => {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700 dark:hover:bg-gray-700 text-sm text-white dark:text-white flex items-center gap-2';
                  div.innerHTML = `<span class="text-blue-400">📄</span> ${item.title}`;
                  div.onclick = () => command({ id: item.id, label: item.title, type: item.type });
                  component.appendChild(div);
                });
              }
              
              if (processItems.length > 0) {
                const header = document.createElement('div');
                header.className = 'px-3 py-1 text-xs text-gray-500 bg-gray-800 border-b border-gray-700';
                header.textContent = 'Process Maps';
                component.appendChild(header);
                
                processItems.forEach((item) => {
                  const div = document.createElement('div');
                  div.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700 dark:hover:bg-gray-700 text-sm text-white dark:text-white flex items-center gap-2';
                  div.innerHTML = `<span class="text-green-400">🗺️</span> ${item.title}`;
                  div.onclick = () => command({ id: item.id, label: item.title, type: item.type });
                  component.appendChild(div);
                });
              }
              
              if (items.length === 0) {
                const div = document.createElement('div');
                div.className = 'px-3 py-2 text-sm text-gray-400 dark:text-gray-400';
                div.textContent = 'No items found';
                component.appendChild(div);
              }
            };

            return {
              onStart: (props: any) => {
                component = document.createElement('div');
                component.className = 'bg-[#272727] dark:bg-[#272727] border border-gray-700 dark:border-gray-700 rounded-md shadow-lg overflow-hidden max-h-64 overflow-y-auto';

                renderItems(props.items, props.command);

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
                renderItems(props.items, props.command);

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
    <div className={cn('border border-gray-600 rounded-md bg-gray-900 overflow-hidden', className)}>
      <MenuBar editor={editor} />
      <div className="min-h-[300px] bg-gray-900">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
