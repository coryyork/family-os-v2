import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Users, Sparkles, X, Plus, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { RaciHelpTooltipContent } from "@/components/issues/raci-help";

type RaciRole = "responsible" | "accountable" | "consulted" | "informed";

interface RaciAssignment {
  id: string;
  goalId: string;
  userId: string;
  role: RaciRole;
  user: { id: string; name: string | null; email: string | null; profileImageUrl: string | null } | null;
}

interface CompanyUser {
  id: string;
  name?: string | null;
  email?: string | null;
  profileImageUrl?: string | null;
}

interface Props {
  goalId: string;
  /**
   * Whether the current user can manage (add / remove / AI-suggest) RACI entries.
   * RACI is intentionally more permissive than other goal edits — anyone who can
   * view the goal can manage RACI — so this is decoupled from goal-level edit rights.
   */
  canManage: boolean;
  /**
   * The goal owner (assignee) id. The owner is *forced* into the Accountable
   * role: their row shows an "Owner" badge and the remove (X) button is hidden.
   * The server also rejects deletes of (ownerId, accountable).
   */
  ownerId?: string | null;
  teamMembers?: CompanyUser[];
}

const ROLE_META: { key: RaciRole; label: string; letter: string; colorClass: string }[] = [
  { key: "responsible", label: "Responsible", letter: "R", colorClass: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" },
  { key: "accountable", label: "Accountable", letter: "A", colorClass: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300" },
  { key: "consulted", label: "Consulted", letter: "C", colorClass: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" },
  { key: "informed", label: "Informed", letter: "I", colorClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" },
];

function initials(name?: string | null) {
  if (!name) return "?";
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function RaciCard({ goalId, canManage, ownerId, teamMembers = [] }: Props) {
  const { toast } = useToast();
  const [openPicker, setOpenPicker] = useState<RaciRole | null>(null);

  const { data: assignments = [], isLoading } = useQuery<RaciAssignment[]>({
    queryKey: ["/api/goals", goalId, "raci"],
  });

  // Source: any user in the same company (not just the goal's team).
  // Falls back to teamMembers if the request fails or isn't ready.
  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ["/api/companies/users"],
    enabled: canManage,
  });

  const pickerUsers: CompanyUser[] = useMemo(() => {
    const seen = new Map<string, CompanyUser>();
    for (const u of companyUsers) seen.set(u.id, u);
    for (const u of teamMembers) if (!seen.has(u.id)) seen.set(u.id, u);
    return Array.from(seen.values()).sort((a, b) =>
      (a.name || a.email || "").localeCompare(b.name || b.email || "")
    );
  }, [companyUsers, teamMembers]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["/api/goals", goalId, "raci"] });

  const addMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: RaciRole }) => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/raci`, { userId, role });
      return res.json();
    },
    onSuccess: () => {
      invalidate();
      setOpenPicker(null);
    },
    onError: (e: any) => toast({ title: "Failed to add", description: e?.message, variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/goals/${goalId}/raci/${id}`);
    },
    onSuccess: invalidate,
  });

  const suggestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/suggest-raci`, {
        teamMembers: pickerUsers.map((m) => ({ id: m.id, name: m.name ?? null })),
      });
      return res.json();
    },
    onSuccess: async (data: Record<RaciRole, string[]>) => {
      const existingPairs = new Set(assignments.map((a) => `${a.userId}:${a.role}`));
      const validIds = new Set(pickerUsers.map((m) => m.id));
      let added = 0;
      for (const role of Object.keys(data) as RaciRole[]) {
        for (const userId of data[role] || []) {
          if (!validIds.has(userId)) continue;
          if (existingPairs.has(`${userId}:${role}`)) continue;
          try {
            await apiRequest("POST", `/api/goals/${goalId}/raci`, { userId, role });
            added++;
          } catch {
            // ignore conflicts
          }
        }
      }
      invalidate();
      toast({ title: `Added ${added} RACI assignment${added === 1 ? "" : "s"}` });
    },
    onError: (e: any) => toast({ title: "Suggestion failed", description: e?.message, variant: "destructive" }),
  });

  const grouped = useMemo(() => {
    const map: Record<RaciRole, RaciAssignment[]> = {
      responsible: [], accountable: [], consulted: [], informed: [],
    };
    for (const a of assignments) map[a.role]?.push(a);
    return map;
  }, [assignments]);

  return (
    <Card id="goal-card-raci" data-testid="card-raci">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-5 w-5 text-purple-500" />
            RACI
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
                    aria-label="What do RACI roles mean?"
                    data-testid="button-goal-raci-help"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <RaciHelpTooltipContent includeOwnerNote />
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </CardTitle>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => suggestMutation.mutate()}
              disabled={suggestMutation.isPending || pickerUsers.length === 0}
              data-testid="button-suggest-raci"
            >
              <Sparkles className="h-4 w-4 mr-1" />
              {suggestMutation.isPending ? "Thinking..." : "Suggest"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLE_META.map((meta) => {
            const items = grouped[meta.key];
            const assignedIds = new Set(items.map((i) => i.userId));
            const available = pickerUsers.filter((m) => !assignedIds.has(m.id));
            return (
              <div
                key={meta.key}
                className="border rounded-md p-3 bg-gray-50/50 dark:bg-gray-800/30"
                data-testid={`raci-col-${meta.key}`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`inline-flex items-center justify-center h-6 w-6 rounded-full font-semibold text-xs ${meta.colorClass}`}>
                    {meta.letter}
                  </span>
                  <span className="text-sm font-medium">{meta.label}</span>
                </div>
                <div className="space-y-1 min-h-[40px]">
                  {isLoading ? (
                    <p className="text-xs text-muted-foreground">Loading…</p>
                  ) : items.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No one assigned</p>
                  ) : (
                    items.map((a) => {
                      const isOwnerRow = !!ownerId && a.userId === ownerId && a.role === "accountable";
                      return (
                        <div
                          key={a.id}
                          className="flex items-center gap-2 group bg-white dark:bg-gray-900 rounded px-2 py-1"
                          data-testid={`raci-assignment-${a.id}`}
                        >
                          <Avatar className="h-5 w-5">
                            {a.user?.profileImageUrl && <AvatarImage src={a.user.profileImageUrl} />}
                            <AvatarFallback className="text-[10px]">{initials(a.user?.name)}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs flex-1 truncate">{a.user?.name || "Unknown"}</span>
                          {isOwnerRow && (
                            <span
                              className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground border rounded px-1 py-px"
                              title="The goal owner is always Accountable"
                              data-testid={`raci-owner-badge-${a.id}`}
                            >
                              Owner
                            </span>
                          )}
                          {canManage && !isOwnerRow && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100"
                              onClick={() => removeMutation.mutate(a.id)}
                              data-testid={`button-remove-raci-${a.id}`}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {canManage && (
                  <Popover
                    open={openPicker === meta.key}
                    onOpenChange={(o) => setOpenPicker(o ? meta.key : null)}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full h-7 mt-2 text-xs justify-start text-muted-foreground hover:text-foreground"
                        disabled={addMutation.isPending}
                        data-testid={`button-add-raci-${meta.key}`}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add person
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 w-64" align="start">
                      <Command>
                        <CommandInput placeholder="Search people…" data-testid={`input-search-raci-${meta.key}`} />
                        <CommandList>
                          <CommandEmpty>
                            {available.length === 0 ? "Everyone is already assigned." : "No matches."}
                          </CommandEmpty>
                          <CommandGroup>
                            {available.map((m) => (
                              <CommandItem
                                key={m.id}
                                value={`${m.name || ""} ${m.email || ""} ${m.id}`}
                                onSelect={() => addMutation.mutate({ userId: m.id, role: meta.key })}
                                data-testid={`option-add-raci-${meta.key}-${m.id}`}
                              >
                                <Avatar className="h-5 w-5 mr-2">
                                  {m.profileImageUrl && <AvatarImage src={m.profileImageUrl} />}
                                  <AvatarFallback className="text-[10px]">{initials(m.name)}</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-col min-w-0">
                                  <span className="text-sm truncate">{m.name || m.email || m.id}</span>
                                  {m.name && m.email && (
                                    <span className="text-[10px] text-muted-foreground truncate">{m.email}</span>
                                  )}
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
