import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserPlus, X, Users } from "lucide-react";

type CollaboratorUser = {
  id: string;
  name: string | null;
  email: string | null;
  profilePhotoPath: string | null;
};

type Collaborator = {
  id: string;
  goalId: string;
  userId: string;
  addedById: string | null;
  createdAt: string;
  user: CollaboratorUser;
};

type CompanyUser = {
  id: string;
  name: string | null;
  email: string | null;
  profilePhotoPath?: string | null;
};

interface GoalCollaboratorsProps {
  goalId: string;
  canEdit: boolean;
}

function initials(name: string | null | undefined, email: string | null | undefined) {
  const src = (name || email || "?").trim();
  return src.split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || "").join("") || "?";
}

export function GoalCollaborators({ goalId, canEdit }: GoalCollaboratorsProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const { data: collaborators = [], isLoading } = useQuery<Collaborator[]>({
    queryKey: ["/api/goals", goalId, "collaborators"],
  });

  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: [`/api/companies/${user?.companyId}/users`],
    enabled: !!user?.companyId && open,
  });

  const addMutation = useMutation({
    mutationFn: async (userId: string) =>
      apiRequest("POST", `/api/goals/${goalId}/collaborators`, { userId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/goals", goalId, "collaborators"] });
      qc.invalidateQueries({ queryKey: ["/api/goals", goalId, "details"] });
      qc.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({ title: "Collaborator added" });
      setSearch("");
    },
    onError: (e: any) => {
      toast({ title: "Failed to add collaborator", description: e?.message, variant: "destructive" });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) =>
      apiRequest("DELETE", `/api/goals/${goalId}/collaborators/${userId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/goals", goalId, "collaborators"] });
      qc.invalidateQueries({ queryKey: ["/api/goals", goalId, "details"] });
      qc.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({ title: "Collaborator removed" });
    },
    onError: (e: any) => {
      toast({ title: "Failed to remove collaborator", description: e?.message, variant: "destructive" });
    },
  });

  const collaboratorIds = new Set(collaborators.map(c => c.userId));
  const q = search.trim().toLowerCase();
  const filteredUsers = companyUsers
    .filter(u => !collaboratorIds.has(u.id))
    .filter(u => {
      if (!q) return true;
      const n = (u.name || "").toLowerCase();
      const e = (u.email || "").toLowerCase();
      return n.includes(q) || e.includes(q);
    })
    .slice(0, 20);

  return (
    <Card data-testid="card-goal-collaborators">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Collaborators
            <span className="text-xs text-muted-foreground font-normal">({collaborators.length})</span>
          </span>
          {canEdit && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" data-testid="button-add-collaborator">
                  <UserPlus className="h-4 w-4 mr-1" /> Add
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-3" align="end">
                <Input
                  placeholder="Search users by name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  data-testid="input-collaborator-search"
                />
                <div className="mt-2 max-h-64 overflow-y-auto">
                  {filteredUsers.length === 0 ? (
                    <div className="text-sm text-muted-foreground py-4 text-center">No users found</div>
                  ) : (
                    filteredUsers.map(u => (
                      <button
                        type="button"
                        key={u.id}
                        onClick={() => addMutation.mutate(u.id)}
                        disabled={addMutation.isPending}
                        className="w-full flex items-center gap-2 px-2 py-2 hover:bg-accent rounded text-left"
                        data-testid={`button-add-collaborator-${u.id}`}
                      >
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={u.profilePhotoPath || undefined} />
                          <AvatarFallback className="text-xs">{initials(u.name, u.email)}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate">{u.name || u.email}</div>
                          {u.name && u.email && (
                            <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : collaborators.length === 0 ? (
          <div className="text-sm text-muted-foreground">
            No collaborators yet. {canEdit ? "Add people to give them view access and notifications." : ""}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {collaborators.map(c => (
              <div
                key={c.id}
                className="flex items-center gap-2 pl-1 pr-2 py-1 bg-muted rounded-full"
                data-testid={`collaborator-${c.userId}`}
              >
                <Avatar className="h-6 w-6">
                  <AvatarImage src={c.user.profilePhotoPath || undefined} />
                  <AvatarFallback className="text-xs">{initials(c.user.name, c.user.email)}</AvatarFallback>
                </Avatar>
                <span className="text-sm">{c.user.name || c.user.email}</span>
                {(canEdit || c.userId === user?.id) && (
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(c.userId)}
                    disabled={removeMutation.isPending}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Remove collaborator"
                    data-testid={`button-remove-collaborator-${c.userId}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
