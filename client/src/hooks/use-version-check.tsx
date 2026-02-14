import { useEffect, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

const VERSION_CHECK_INTERVAL = 60_000;

export function useVersionCheck() {
  const { toast } = useToast();
  const knownVersion = useRef<string | null>(null);
  const hasNotified = useRef(false);

  useEffect(() => {
    async function checkVersion() {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const serverVersion = data.version as string;

        if (knownVersion.current === null) {
          knownVersion.current = serverVersion;
          return;
        }

        if (serverVersion !== knownVersion.current && !hasNotified.current) {
          hasNotified.current = true;
          toast({
            title: "New update available",
            description: "A newer version of the app is ready.",
            duration: 0,
            action: (
              <ToastAction altText="Refresh" onClick={() => window.location.reload()}>
                Refresh
              </ToastAction>
            ),
          });
        }
      } catch {}
    }

    checkVersion();
    const interval = setInterval(checkVersion, VERSION_CHECK_INTERVAL);
    return () => clearInterval(interval);
  }, [toast]);
}
