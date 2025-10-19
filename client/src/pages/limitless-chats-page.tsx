import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTeam } from "@/contexts/team-context";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { MessageSquare, Loader2, Calendar as CalendarIcon, Clock } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface Chat {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

interface ChatsResponse {
  data: {
    chats: Chat[];
  };
  meta: {
    chats: {
      nextCursor?: string;
      count: number;
    };
  };
}

interface ChatDetailResponse {
  data: {
    chat: Chat;
  };
}

export default function LimitlessChatsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [loadingChatId, setLoadingChatId] = useState<string | null>(null);

  const safeFormatDate = (dateString: string | undefined, formatString: string, fallback = "N/A") => {
    if (!dateString) return fallback;
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return fallback;
      return format(date, formatString);
    } catch {
      return fallback;
    }
  };

  // Fetch chats
  const { data: chatsData, isLoading, error } = useQuery<ChatsResponse>({
    queryKey: ["/api/limitless/chats"],
    queryFn: async () => {
      const response = await fetch(`/api/limitless/chats`, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch chats');
      }
      
      return response.json();
    },
  });

  // Fetch specific chat details
  const fetchChatDetails = async (id: string) => {
    const response = await fetch(`/api/limitless/chats/${id}`, {
      credentials: 'include',
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to fetch chat details');
    }
    
    return response.json();
  };

  const handleChatClick = async (chat: Chat) => {
    // Fetch full details first before opening dialog
    setLoadingChatId(chat.id);
    try {
      const details: ChatDetailResponse = await fetchChatDetails(chat.id);
      setSelectedChat(details.data.chat);
      setIsDetailsOpen(true);
    } catch (error) {
      console.error('Error fetching chat details:', error);
      toast({
        title: "Error",
        description: "Failed to load chat details",
        variant: "destructive",
      });
    } finally {
      setLoadingChatId(null);
    }
  };

  const chats = chatsData?.data?.chats || [];

  return (
    <div className="flex h-screen bg-black dark:bg-black">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={handleTeamChange} 
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          user={user || undefined} 
          teams={teams} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
          onNewItem={() => {}}
        />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white dark:text-white">
                  Limitless Chats
                </h1>
                <p className="text-gray-400 dark:text-gray-400 mt-1">
                  Your conversations with Limitless AI
                </p>
              </div>
              <Link href="/settings">
                <Button variant="outline" data-testid="button-settings">
                  Settings
                </Button>
              </Link>
            </div>

            {/* Error State */}
            {error && (
              <Card className="bg-red-900/20 border-red-700/50">
                <CardContent className="pt-6">
                  <p className="text-red-400">
                    {error instanceof Error ? error.message : "Failed to load chats"}
                  </p>
                  <Link href="/settings">
                    <Button className="mt-4" variant="outline">
                      Configure Limitless Settings
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {/* Loading State */}
            {isLoading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400 dark:text-gray-400" />
              </div>
            )}

            {/* Chats Grid */}
            {!isLoading && !error && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {chats.length === 0 ? (
                  <Card className="col-span-full bg-[#272727] dark:bg-[#272727] border-gray-700 dark:border-gray-700">
                    <CardContent className="pt-6 text-center">
                      <MessageSquare className="h-12 w-12 mx-auto mb-4 text-gray-400 dark:text-gray-400" />
                      <p className="text-gray-400 dark:text-gray-400">
                        No chats found
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  chats.map((chat) => (
                    <Card
                      key={chat.id}
                      className="bg-[#272727] dark:bg-[#272727] border-gray-700 dark:border-gray-700 hover:border-gray-500 dark:hover:border-gray-500 transition-colors cursor-pointer relative"
                      onClick={() => handleChatClick(chat)}
                      data-testid={`card-chat-${chat.id}`}
                    >
                      {loadingChatId === chat.id && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-lg z-10">
                          <Loader2 className="h-6 w-6 animate-spin text-white" />
                        </div>
                      )}
                      <CardHeader>
                        <CardTitle className="text-lg line-clamp-2 text-white dark:text-white">
                          {chat.title}
                        </CardTitle>
                        <CardDescription className="line-clamp-2 text-gray-400 dark:text-gray-400">
                          {chat.messages.length} messages
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-col gap-2 text-xs text-gray-400 dark:text-gray-400">
                          <div className="flex items-center gap-1">
                            <CalendarIcon className="h-3 w-3" />
                            {safeFormatDate(chat.updatedAt, "MMM d, yyyy")}
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {safeFormatDate(chat.updatedAt, "h:mm a")}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* Load More */}
            {chatsData?.meta?.chats?.nextCursor && (
              <div className="flex justify-center">
                <Button variant="outline">
                  Load More
                </Button>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Chat Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedChat?.title}</DialogTitle>
            <DialogDescription asChild>
              {selectedChat && (
                <div className="flex flex-col gap-1 text-sm">
                  <span className="flex items-center gap-1">
                    <CalendarIcon className="h-3 w-3" />
                    {safeFormatDate(selectedChat.updatedAt, "MMMM d, yyyy")}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {safeFormatDate(selectedChat.updatedAt, "h:mm a")}
                  </span>
                </div>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {/* Messages */}
            <div className="space-y-4">
              {selectedChat?.messages.map((message, index) => (
                <div
                  key={index}
                  className={`p-4 rounded-lg ${
                    message.role === "user"
                      ? "bg-blue-900/20 border border-blue-700/50"
                      : "bg-[#272727] border border-gray-700"
                  }`}
                >
                  <div className="font-semibold text-sm mb-2 text-white">
                    {message.role === "user" ? "You" : "Limitless AI"}
                  </div>
                  <div className="text-sm text-gray-300 whitespace-pre-wrap">
                    {message.content}
                  </div>
                  <div className="text-xs text-gray-500 mt-2">
                    {safeFormatDate(message.timestamp, "MMM d, yyyy h:mm a")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
