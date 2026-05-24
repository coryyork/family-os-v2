import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@shared/schema";

/**
 * When a detail page fails to load (404/403) because the resource lives in a
 * different org than the user's active one, this hook tries to resolve the
 * resource's owning org and — if the user belongs to it — auto-switches and
 * lets the page refetch against the correct company. Runs at most once per
 * mount to guard against loops.
 */
export function useDeepLinkOrgSwitch(opts: {
  entityType: string;
  entityId: string | null | undefined;
  hasError: boolean;
}) {
  const { entityType, entityId, hasError } = opts;
  const queryClient = useQueryClient();
  const { data: user } = useQuery<User | undefined>({ queryKey: ["/api/user"] });
  const { toast } = useToast();
  const attemptedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!entityId || !hasError) return;
    // Wait until the active user (and therefore active company) is hydrated.
    // Otherwise we'd "use up" our one-shot attempt before we can compare orgs.
    const activeCompanyId = user?.companyId ?? null;
    if (!activeCompanyId) return;
    if (attemptedRef.current === entityId) return;
    attemptedRef.current = entityId;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/resolve-entity-org?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(entityId)}`,
          { credentials: "include" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const targetCompanyId: string | undefined = data?.companyId;
        const targetCompanyName: string | undefined = data?.companyName;
        if (!targetCompanyId || targetCompanyId === activeCompanyId) {
          return;
        }
        await apiRequest("POST", "/api/switch-company", { companyId: targetCompanyId });
        await queryClient.refetchQueries({ queryKey: ["/api/user"] });
        try {
          localStorage.removeItem("selectedTeamId");
        } catch {
          // ignore
        }
        queryClient.removeQueries();
        queryClient.invalidateQueries();
        toast({
          title: targetCompanyName
            ? `Switched to ${targetCompanyName}`
            : "Switched organization",
        });
      } catch (err) {
        console.error("Deep-link org switch failed:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [entityType, entityId, hasError, user?.companyId, queryClient, toast]);
}
