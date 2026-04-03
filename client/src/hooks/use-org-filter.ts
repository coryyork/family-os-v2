import { useState, useEffect, useCallback } from "react";

export interface OrgTeam {
  id: string;
  name: string;
}

export function useOrgFilter(teams: OrgTeam[], widgetKey: string) {
  const storageKey = `orgFilter_${widgetKey}`;

  const [selectedTeamIds, setSelectedTeamIds] = useState<Set<string>>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null) {
          const parsed = JSON.parse(saved) as string[];
          return new Set(parsed);
        }
      } catch {
      }
    }
    return new Set(teams.map((t) => t.id));
  });

  useEffect(() => {
    if (teams.length === 0) return;

    setSelectedTeamIds((prev) => {
      let savedIds: Set<string> | null = null;
      let hadSavedValue = false;

      try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null) {
          hadSavedValue = true;
          savedIds = new Set(JSON.parse(saved) as string[]);
        }
      } catch {
      }

      if (hadSavedValue && savedIds !== null) {
        const currentTeamIds = new Set(teams.map((t) => t.id));
        const filtered = new Set<string>();
        for (const id of savedIds) {
          if (currentTeamIds.has(id)) {
            filtered.add(id);
          }
        }
        return filtered;
      }

      return new Set(teams.map((t) => t.id));
    });
  }, [teams.map((t) => t.id).join(",")]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(storageKey, JSON.stringify([...selectedTeamIds]));
      } catch {
      }
    }
  }, [selectedTeamIds, storageKey]);

  const toggleTeam = useCallback((teamId: string) => {
    setSelectedTeamIds((prev) => {
      const next = new Set(prev);
      if (next.has(teamId)) {
        next.delete(teamId);
      } else {
        next.add(teamId);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedTeamIds(new Set(teams.map((t) => t.id)));
  }, [teams]);

  const clearAll = useCallback(() => {
    setSelectedTeamIds(new Set());
  }, []);

  const isAllSelected = teams.length > 0 && teams.every((t) => selectedTeamIds.has(t.id));
  const isNoneSelected = selectedTeamIds.size === 0;

  return {
    selectedTeamIds,
    toggleTeam,
    selectAll,
    clearAll,
    isAllSelected,
    isNoneSelected,
  };
}
