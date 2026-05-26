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
import { Users, X, Plus, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { RaciHelpTooltipContent } from "./raci-help";

type RaciRole = "responsible" | "accountable" | "consulted" | "informed";

interface RaciAssignment {
  id: string;
  issueId: string;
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
  issueId: string;
  canManage: boolean;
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

export function IssueRaciCard({ issueId, canManage }: Props) {
  const { toast } = useToast();
  const [openPicker, setOpenPicker] = useState<RaciRole | null>(null);

  const { data: assignments = [], isLoading } = useQuery<RaciAssignment[]>({
    queryKey: ["/api/issues", issueId, "raci"],
  });

  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ["/api/companies/users"],
    enabled: canManage,
  });

  const pickerUsers: CompanyUser[] = useMemo(() => {
    return [...companyUsers].sort((a, b) =>
      (a.name || a.email || "").localeCompare(b.name || b.email || "")
    );
  }, [companyUsers]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "raci"] });

  const addMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: RaciRole }) => {
      const res = await apiRequest("POST", `/api/issues/${issueId}/raci`, { userId, role });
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
      await apiRequest("DELETE", `/api/issues/${issueId}/raci/${id}`);
    },
    onSuccess: invalidate,
  });

  const grouped = useMemo(() => {
    const map: Record<RaciRole, RaciAssignment[]> = {
      responsible: [], accountable: [], consulted: [], informed: [],
    };
    for (const a of assignments) map[a.role]?.push(a);
    return map;
  }, [assignments]);

  return (
    <Card className="mb-6" id="issue-card-raci" data-testid="card-issue-raci">
      <CardHeader className="pb-3">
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
                  data-testid="button-issue-raci-help"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs">
                <RaciHelpTooltipContent />
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </CardTitle>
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
                data-testid={`issue-raci-col-${meta.key}`}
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
                    items.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center gap-2 group bg-white dark:bg-gray-900 rounded px-2 py-1"
                        data-testid={`issue-raci-assignment-${a.id}`}
                      >
                        <Avatar className="h-5 w-5">
                          {a.user?.profileImageUrl && <AvatarImage src={a.user.profileImageUrl} />}
                          <AvatarFallback className="text-[10px]">{initials(a.user?.name)}</AvatarFallback>
                        </Avatar>
                        <span className="text-xs flex-1 truncate">{a.user?.name || "Unknown"}</span>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100"
                            onClick={() => removeMutation.mutate(a.id)}
                            data-testid={`button-remove-issue-raci-${a.id}`}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ))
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
                        data-testid={`button-add-issue-raci-${meta.key}`}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add person
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 w-64" align="start">
                      <Command>
                        <CommandInput placeholder="Search people…" data-testid={`input-search-issue-raci-${meta.key}`} />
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
                                data-testid={`option-add-issue-raci-${meta.key}-${m.id}`}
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
