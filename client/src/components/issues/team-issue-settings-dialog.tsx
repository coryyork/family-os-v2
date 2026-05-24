import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Plus, X, Check } from "lucide-react";

interface CompanyUser {
  id: string;
  name?: string | null;
  email?: string | null;
  username?: string | null;
  profileImageUrl?: string | null;
}

interface SettingsResponse {
  notifyOnIssueCreated: boolean;
  recipientUserIds: string[];
  recipients: Array<{ id: string; name: string | null; email: string | null }>;
}

interface Props {
  teamId: string;
  teamName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function initials(name?: string | null) {
  if (!name) return "?";
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function TeamIssueSettingsDialog({ teamId, teamName, open, onOpenChange }: Props) {
  const { toast } = useToast();
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: settings, isLoading } = useQuery<SettingsResponse>({
    queryKey: ["/api/teams", teamId, "issue-settings"],
    enabled: open && !!teamId,
  });

  const { data: companyUsers = [] } = useQuery<CompanyUser[]>({
    queryKey: ["/api/companies/users"],
    enabled: open,
  });

  useEffect(() => {
    if (settings) {
      setNotifyEnabled(settings.notifyOnIssueCreated);
      setRecipientIds(settings.recipientUserIds);
    }
  }, [settings]);

  const recipientSet = useMemo(() => new Set(recipientIds), [recipientIds]);

  const sortedUsers = useMemo(
    () =>
      [...companyUsers].sort((a, b) =>
        (a.name || a.email || a.username || "").localeCompare(b.name || b.email || b.username || "")
      ),
    [companyUsers]
  );

  const selectedUsers = useMemo(
    () => sortedUsers.filter((u) => recipientSet.has(u.id)),
    [sortedUsers, recipientSet]
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", `/api/teams/${teamId}/issue-settings`, {
        notifyOnIssueCreated: notifyEnabled,
        recipientUserIds: recipientIds,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "issue-settings"] });
      toast({ title: "Settings saved", description: "Issues settings updated for this team." });
      onOpenChange(false);
    },
    onError: (e: any) => {
      toast({ title: "Failed to save", description: e?.message || "Please try again.", variant: "destructive" });
    },
  });

  const toggleRecipient = (id: string) => {
    setRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="dialog-team-issue-settings">
        <DialogHeader>
          <DialogTitle>{teamName ? `${teamName} — Issues settings` : "Issues settings"}</DialogTitle>
          <DialogDescription>
            Configure how this team handles new issues.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="notify-toggle" className="text-sm font-medium">
                Notify users when a new issue is created
              </Label>
              <p className="text-xs text-muted-foreground">
                When on, the people below are auto-followed and get an in-app + email
                notification for every new issue on this team.
              </p>
            </div>
            <Switch
              id="notify-toggle"
              checked={notifyEnabled}
              onCheckedChange={setNotifyEnabled}
              data-testid="switch-notify-on-issue-created"
            />
          </div>

          <div className={notifyEnabled ? "" : "opacity-50 pointer-events-none"}>
            <Label className="text-sm font-medium mb-2 block">
              Auto-notify these users on every new issue
            </Label>
            <div className="border rounded-md p-2 min-h-[64px] bg-gray-50/50 dark:bg-gray-800/30">
              <div className="flex flex-wrap gap-1">
                {selectedUsers.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic px-1 py-1">
                    No recipients selected.
                  </p>
                ) : (
                  selectedUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center gap-1.5 bg-white dark:bg-gray-900 border rounded-full pl-1 pr-2 py-0.5"
                      data-testid={`chip-recipient-${u.id}`}
                    >
                      <Avatar className="h-5 w-5">
                        {u.profileImageUrl && <AvatarImage src={u.profileImageUrl} />}
                        <AvatarFallback className="text-[10px]">{initials(u.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs truncate max-w-[140px]">
                        {u.name || u.email || u.username || u.id}
                      </span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => toggleRecipient(u.id)}
                        data-testid={`button-remove-recipient-${u.id}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 mt-2 text-xs text-muted-foreground hover:text-foreground"
                    data-testid="button-add-recipient"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add person
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-72" align="start">
                  <Command>
                    <CommandInput placeholder="Search people…" data-testid="input-search-recipients" />
                    <CommandList>
                      <CommandEmpty>No matches.</CommandEmpty>
                      <CommandGroup>
                        {sortedUsers.map((u) => {
                          const selected = recipientSet.has(u.id);
                          return (
                            <CommandItem
                              key={u.id}
                              value={`${u.name || ""} ${u.email || ""} ${u.username || ""} ${u.id}`}
                              onSelect={() => toggleRecipient(u.id)}
                              data-testid={`option-recipient-${u.id}`}
                            >
                              <div className="flex items-center gap-2 w-full">
                                <Avatar className="h-5 w-5">
                                  {u.profileImageUrl && <AvatarImage src={u.profileImageUrl} />}
                                  <AvatarFallback className="text-[10px]">{initials(u.name)}</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-col min-w-0 flex-1">
                                  <span className="text-sm truncate">
                                    {u.name || u.email || u.username || u.id}
                                  </span>
                                  {u.name && (u.email || u.username) && (
                                    <span className="text-[10px] text-muted-foreground truncate">
                                      {u.email || u.username}
                                    </span>
                                  )}
                                </div>
                                {selected && <Check className="h-4 w-4 text-primary" />}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saveMutation.isPending}
            data-testid="button-cancel-issue-settings"
          >
            Cancel
          </Button>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || isLoading}
            data-testid="button-save-issue-settings"
          >
            {saveMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
