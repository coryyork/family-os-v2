import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Vote, Loader2, Plus, Check, AlertCircle } from "lucide-react";
import { Helmet } from "react-helmet-async";

interface VotingOption {
  id: string;
  content: string;
  voteCount: number;
  author: { name: string };
}

interface PublicVoteData {
  todoTitle: string;
  todoDescription: string;
  options: VotingOption[];
  allowNewOptions: boolean;
  multipleVotes: boolean;
}

export default function PublicVotePage() {
  const { token } = useParams<{ token: string }>();
  const { toast } = useToast();
  const [voterName, setVoterName] = useState("");
  const [hasVoted, setHasVoted] = useState<Set<string>>(new Set());
  const [newOptionText, setNewOptionText] = useState("");
  const [authorName, setAuthorName] = useState("");

  // Load voter name from localStorage
  useEffect(() => {
    const savedName = localStorage.getItem(`vote_${token}_name`);
    if (savedName) {
      setVoterName(savedName);
    }
    const savedVotes = localStorage.getItem(`vote_${token}_votes`);
    if (savedVotes) {
      setHasVoted(new Set(JSON.parse(savedVotes)));
    }
  }, [token]);

  const { data: voteData, isLoading, error, refetch } = useQuery<PublicVoteData>({
    queryKey: ["/api/public/vote", token],
    queryFn: async () => {
      const res = await fetch(`/api/public/vote/${token}`);
      if (!res.ok) {
        throw new Error("Vote not found or no longer available");
      }
      return res.json();
    },
    refetchInterval: 5000,
    enabled: !!token,
  });

  const castVoteMutation = useMutation({
    mutationFn: async (optionId: string) => {
      const res = await fetch(`/api/public/vote/${token}/cast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId, voterName }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to vote");
      }
      return res.json();
    },
    onSuccess: (data, optionId) => {
      // In single choice mode, the server removes previous votes, so we only track the current one
      const newVotes = new Set<string>();
      newVotes.add(optionId);
      setHasVoted(newVotes);
      localStorage.setItem(`vote_${token}_votes`, JSON.stringify([...newVotes]));
      localStorage.setItem(`vote_${token}_name`, voterName);
      refetch();
      toast({
        title: "Vote recorded!",
        description: "Your vote has been counted",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to vote",
        variant: "destructive",
      });
    },
  });

  const addOptionMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/vote/${token}/option`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newOptionText, authorName }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to add option");
      }
      return res.json();
    },
    onSuccess: () => {
      setNewOptionText("");
      refetch();
      toast({
        title: "Option added!",
        description: "Your option has been added to the vote",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to add option",
        variant: "destructive",
      });
    },
  });

  const handleVote = (optionId: string) => {
    if (!voterName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter your name before voting",
        variant: "destructive",
      });
      return;
    }
    castVoteMutation.mutate(optionId);
  };

  const handleAddOption = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOptionText.trim()) {
      toast({
        title: "Option required",
        description: "Please enter an option",
        variant: "destructive",
      });
      return;
    }
    if (!authorName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter your name",
        variant: "destructive",
      });
      return;
    }
    addOptionMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Loader2 className="h-8 w-8 animate-spin text-white" />
      </div>
    );
  }

  if (error || !voteData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Vote Not Found</h2>
            <p className="text-muted-foreground">
              This vote may have been removed or made private.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalVotes = voteData.options.reduce((sum, opt) => sum + opt.voteCount, 0);

  return (
    <>
      <Helmet>
        <title>{voteData.todoTitle} - Public Vote | Family OS</title>
        <meta name="description" content={`Vote on: ${voteData.todoTitle}`} />
      </Helmet>
      
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-8">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Header */}
          <Card className="border-green-500/30 bg-slate-800/50 backdrop-blur">
            <CardHeader className="text-center">
              <div className="mx-auto p-3 rounded-full bg-green-500/20 w-fit mb-4">
                <Vote className="h-8 w-8 text-green-400" />
              </div>
              <CardTitle className="text-2xl text-white">{voteData.todoTitle}</CardTitle>
              {voteData.todoDescription && (
                <CardDescription className="text-slate-300">
                  {voteData.todoDescription}
                </CardDescription>
              )}
              <p className="text-sm text-slate-400 mt-2">
                {voteData.options.length} options · {totalVotes} votes
              </p>
            </CardHeader>
          </Card>

          {/* Voter Name Input */}
          <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
            <CardContent className="pt-6">
              <Label htmlFor="voter-name" className="text-white">Your Name</Label>
              <Input
                id="voter-name"
                value={voterName}
                onChange={(e) => setVoterName(e.target.value)}
                placeholder="Enter your name to vote"
                className="mt-2 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                data-testid="input-voter-name"
              />
              <p className="text-xs text-slate-400 mt-2">
                Your name will be used to identify your vote
              </p>
            </CardContent>
          </Card>

          {/* Voting Options */}
          <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg text-white">Vote Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {voteData.options.map((option) => {
                const percentage = totalVotes > 0 ? Math.round((option.voteCount / totalVotes) * 100) : 0;
                const voted = hasVoted.has(option.id);
                
                return (
                  <div
                    key={option.id}
                    className={`relative p-4 rounded-lg border transition-all ${
                      voted 
                        ? 'border-green-500 bg-green-900/30' 
                        : 'border-slate-600 hover:border-green-500/50 bg-slate-700/30'
                    }`}
                    data-testid={`vote-option-${option.id}`}
                  >
                    {/* Progress bar background */}
                    <div 
                      className="absolute inset-0 bg-green-500/20 rounded-lg transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                    
                    <div className="relative flex items-center justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{option.content}</p>
                        <p className="text-xs text-slate-400 mt-1">by {option.author.name}</p>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-white min-w-[3rem] text-right">
                          {option.voteCount} ({percentage}%)
                        </span>
                        <Button
                          size="sm"
                          variant={voted ? "default" : "outline"}
                          onClick={() => handleVote(option.id)}
                          disabled={castVoteMutation.isPending || voted || !voterName.trim()}
                          className={`min-w-[80px] ${voted ? 'bg-green-600 hover:bg-green-700' : ''}`}
                          data-testid={`button-vote-option-${option.id}`}
                        >
                          {castVoteMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : voted ? (
                            <>
                              <Check className="h-4 w-4 mr-1" />
                              Voted
                            </>
                          ) : (
                            "Vote"
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Add New Option */}
          {voteData.allowNewOptions && (
            <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg text-white">Add Your Option</CardTitle>
                <CardDescription className="text-slate-400">
                  Suggest a new option for others to vote on
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddOption} className="space-y-4">
                  <div>
                    <Label htmlFor="author-name" className="text-white">Your Name</Label>
                    <Input
                      id="author-name"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Enter your name"
                      className="mt-2 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                      data-testid="input-author-name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="new-option" className="text-white">New Option</Label>
                    <Input
                      id="new-option"
                      value={newOptionText}
                      onChange={(e) => setNewOptionText(e.target.value)}
                      placeholder="Enter your suggestion"
                      className="mt-2 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                      data-testid="input-new-option"
                    />
                  </div>
                  <Button 
                    type="submit" 
                    disabled={addOptionMutation.isPending || !newOptionText.trim() || !authorName.trim()}
                    className="w-full bg-green-600 hover:bg-green-700"
                    data-testid="button-add-option"
                  >
                    {addOptionMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Plus className="h-4 w-4 mr-2" />
                        Add Option
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Footer */}
          <div className="text-center text-slate-400 text-sm">
            <p>Powered by Family OS</p>
          </div>
        </div>
      </div>
    </>
  );
}
