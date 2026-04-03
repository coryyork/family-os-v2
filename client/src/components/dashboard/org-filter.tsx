import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Building2, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OrgTeam } from "@/hooks/use-org-filter";

interface OrgFilterProps {
  teams: OrgTeam[];
  selectedTeamIds: Set<string>;
  onToggleTeam: (teamId: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  isAllSelected: boolean;
}

export function OrgFilter({
  teams,
  selectedTeamIds,
  onToggleTeam,
  onSelectAll,
  onClearAll,
  isAllSelected,
}: OrgFilterProps) {
  if (teams.length <= 1) return null;

  const selectedCount = [...selectedTeamIds].filter((id) => teams.some((t) => t.id === id)).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-7 gap-1 text-xs px-2",
            !isAllSelected && "border-primary text-primary"
          )}
          data-testid="button-org-filter"
        >
          <Building2 className="h-3 w-3" />
          <span className="hidden sm:inline">
            {isAllSelected ? "All Orgs" : `${selectedCount} Org${selectedCount !== 1 ? "s" : ""}`}
          </span>
          <span className="sm:hidden">{isAllSelected ? "All" : selectedCount}</span>
          <ChevronDown className="h-3 w-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-2" align="end">
        <div className="space-y-1">
          <div className="flex items-center justify-between px-1 pb-1 border-b mb-1">
            <span className="text-xs font-medium text-muted-foreground">Filter by org</span>
            <button
              className="text-xs text-primary hover:underline"
              onClick={isAllSelected ? onClearAll : onSelectAll}
              data-testid="button-org-filter-toggle-all"
            >
              {isAllSelected ? "Clear all" : "Select all"}
            </button>
          </div>
          {teams.map((team) => (
            <label
              key={team.id}
              className="flex items-center gap-2 px-1 py-1 rounded-sm hover:bg-accent cursor-pointer"
              data-testid={`org-filter-option-${team.id}`}
            >
              <Checkbox
                checked={selectedTeamIds.has(team.id)}
                onCheckedChange={() => onToggleTeam(team.id)}
                className="h-3.5 w-3.5"
              />
              <span className="text-sm truncate">{team.name}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
