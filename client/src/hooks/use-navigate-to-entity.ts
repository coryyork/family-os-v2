import { useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@shared/schema";

export interface NavigateToEntityArgs {
  url: string;
  companyId?: string | null;
  companyName?: string | null;
  entityType?: string | null;
  entityId?: string | null;
}

/**
 * Returns an async navigator that ensures the user's active company matches
 * the resource's owning org before opening a cross-org deep link.
 *
 * - If `companyId` is provided and differs from the active org, calls the
 *   existing /api/switch-company flow, refetches the user, clears the cache
 *   (mirroring the sidebar's manual switch) and shows a toast.
 * - If `companyId` is omitted but `entityType`+`entityId` are provided, it
 *   first resolves the owning org via /api/resolve-entity-org.
 * - If the resource isn't in any org the user belongs to (resolver 404),
 *   navigates anyway so the existing access-denied UI shows.
 */
export function useNavigateToEntity() {
  const queryClient = useQueryClient();
  const { data: user } = useQuery<User | undefined>({ queryKey: ["/api/user"] });
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  return useCallback(
    async ({ url, companyId, companyName, entityType, entityId }: NavigateToEntityArgs) => {
      const activeCompanyId = user?.companyId ?? null;

      let targetCompanyId = companyId ?? null;
      let targetCompanyName = companyName ?? null;

      // If we don't know the owning org but have an entity, resolve it.
      if (!targetCompanyId && entityType && entityId) {
        try {
          const res = await fetch(
            `/api/resolve-entity-org?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(entityId)}`,
            { credentials: "include" }
          );
          if (res.ok) {
            const data = await res.json();
            targetCompanyId = data.companyId ?? null;
            targetCompanyName = data.companyName ?? null;
          }
        } catch {
          // ignore — fall through to plain navigation
        }
      }

      if (
        targetCompanyId &&
        activeCompanyId &&
        targetCompanyId !== activeCompanyId
      ) {
        try {
          await apiRequest("POST", "/api/switch-company", { companyId: targetCompanyId });
          // Refresh the cached user so anything keyed off user.companyId sees the
          // new value before team-scoped queries are allowed to refetch.
          await queryClient.refetchQueries({ queryKey: ["/api/user"] });
          // Clear stale team selection for the OLD company.
          try {
            localStorage.removeItem("selectedTeamId");
          } catch {
            // ignore
          }
          // Drop all cached company-scoped data and refetch.
          queryClient.removeQueries();
          queryClient.invalidateQueries();

          toast({
            title: targetCompanyName
              ? `Switched to ${targetCompanyName}`
              : "Switched organization",
          });
        } catch (err) {
          console.error("Auto-switch company failed:", err);
          // Still navigate — the destination page will show its normal error state.
        }
      }

      setLocation(url);
    },
    [user?.companyId, queryClient, toast, setLocation]
  );
}
