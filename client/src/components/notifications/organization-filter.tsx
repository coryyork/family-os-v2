import { useEffect, useMemo, useState } from "react";
import { Building2, Check, ChevronDown } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";

interface CompanyOption {
  id: string;
  name: string;
}

const ALL_VALUE = "__all__";

function loadSelection(key: string): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : null;
  } catch {
    return null;
  }
}

function saveSelection(key: string, ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {}
}

export interface OrganizationFilterValue {
  companies: CompanyOption[];
  selectedIds: Set<string>;
  isAll: boolean;
  ready: boolean;
}

export function useOrganizationFilter(): OrganizationFilterValue & {
  toggleCompany: (id: string) => void;
  selectAll: () => void;
} {
  const { user } = useAuth();
  const storageKey = user?.id ? `paige.notif.orgFilter.${user.id}` : null;

  const { data: companies = [] } = useQuery<CompanyOption[]>({
    queryKey: ["/api/companies"],
    enabled: !!user?.id,
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!storageKey) return;
    const saved = loadSelection(storageKey);
    if (saved && saved.length > 0) {
      setSelectedIds(new Set(saved));
    }
    setHydrated(true);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || !hydrated) return;
    saveSelection(storageKey, Array.from(selectedIds));
  }, [selectedIds, storageKey, hydrated]);

  const toggleCompany = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (id === ALL_VALUE) {
        return new Set<string>();
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set<string>());

  const isAll = selectedIds.size === 0;

  return {
    companies,
    selectedIds,
    isAll,
    ready: hydrated,
    toggleCompany,
    selectAll,
  };
}

interface OrganizationFilterProps {
  value: OrganizationFilterValue & {
    toggleCompany: (id: string) => void;
    selectAll: () => void;
  };
  size?: "sm" | "default";
}

export function OrganizationFilter({ value, size = "sm" }: OrganizationFilterProps) {
  const { companies, selectedIds, isAll, toggleCompany, selectAll } = value;

  const label = useMemo(() => {
    if (isAll) return "All organizations";
    if (selectedIds.size === 1) {
      const id = Array.from(selectedIds)[0];
      const found = companies.find((c) => c.id === id);
      return found?.name || "1 organization";
    }
    return `${selectedIds.size} organizations`;
  }, [companies, selectedIds, isAll]);

  if (companies.length <= 1) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={size === "sm" ? "sm" : "default"}
          className="h-7 px-2 text-xs text-gray-300 hover:text-cyan-300 hover:bg-cyan-500/10 border border-cyan-500/20"
          data-testid="button-org-filter"
        >
          <Building2 className="h-3 w-3 mr-1" />
          <span className="truncate max-w-[140px]">{label}</span>
          <ChevronDown className="h-3 w-3 ml-1" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 bg-gray-900 border-cyan-500/30"
        data-testid="popup-org-filter"
      >
        <DropdownMenuLabel className="text-xs text-gray-400">
          Filter by organization
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-cyan-500/20" />
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            selectAll();
          }}
          className="text-sm cursor-pointer"
          data-testid="org-filter-all"
        >
          <div className="w-4 mr-2 flex items-center justify-center">
            {isAll && <Check className="h-3.5 w-3.5 text-cyan-400" />}
          </div>
          <span className={isAll ? "text-cyan-300" : "text-gray-200"}>
            All organizations
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-cyan-500/20" />
        {companies.map((c) => {
          const checked = selectedIds.has(c.id);
          return (
            <DropdownMenuItem
              key={c.id}
              onSelect={(e) => {
                e.preventDefault();
                toggleCompany(c.id);
              }}
              className="text-sm cursor-pointer"
              data-testid={`org-filter-item-${c.id}`}
            >
              <div className="w-4 mr-2 flex items-center justify-center">
                {checked && <Check className="h-3.5 w-3.5 text-cyan-400" />}
              </div>
              <span className={checked ? "text-cyan-300" : "text-gray-200"}>
                {c.name}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// IMPORTANT: in the "All organizations" view we MUST pass through notifications
// whose companyId is null (e.g. server-side org resolve failed for a deleted
// related entity). Dropping them here would re-introduce the bug where the
// unread badge says N but the dropdown shows "No notifications yet".
export function filterNotificationsByOrg<T extends { companyId?: string | null }>(
  notifications: T[],
  value: OrganizationFilterValue,
): T[] {
  if (value.isAll) return notifications;
  return notifications.filter(
    (n) => n.companyId != null && value.selectedIds.has(n.companyId),
  );
}
