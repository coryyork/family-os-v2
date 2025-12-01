import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const contentType = res.headers.get('content-type');
    let errorData: any = {};
    
    try {
      // Read the response body once
      const responseText = await res.text();
      
      // Try to parse as JSON if the response is JSON
      if (contentType && contentType.includes('application/json') && responseText) {
        try {
          errorData = JSON.parse(responseText);
        } catch (parseError) {
          // JSON parsing failed, treat as text
          errorData = {
            message: responseText || res.statusText,
            error: 'Parse Error',
            details: responseText
          };
        }
      } else {
        // Non-JSON response or empty body
        errorData = {
          message: responseText || res.statusText,
          error: `HTTP ${res.status}`,
          details: responseText || res.statusText
        };
      }
    } catch (readError) {
      // Failed to read response body
      errorData = {
        message: res.statusText,
        error: `HTTP ${res.status}`,
        details: 'Failed to read error response'
      };
    }
    
    // Create an error with the parsed/structured data
    const error: any = new Error(errorData.message || `${res.status}: ${res.statusText}`);
    error.status = res.status;
    error.details = errorData.details;
    error.error = errorData.error;
    throw error;
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "returnNull" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: 60000, // 60 seconds - longer cache to reduce API calls
      gcTime: 10 * 60 * 1000, // 10 minutes garbage collection
      retry: false, // Don't retry - rate limits need time to reset
      // Don't throw errors to avoid unhandled rejections
      throwOnError: false,
    },
    mutations: {
      retry: false, // Don't retry mutations
      // Don't throw errors to avoid unhandled rejections
      throwOnError: false,
    },
  },
});
