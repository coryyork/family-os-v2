import { useQuery } from "@tanstack/react-query";
import { formatInTimeZone, toZonedTime } from "date-fns-tz";
import { format, formatDistanceToNow, isToday, isYesterday, isTomorrow } from "date-fns";

interface UserTimezoneSettings {
  timezone: string | null;
  orgTimezone: string;
}

// Get browser timezone as ultimate fallback
const BROWSER_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useUserTimezone() {
  const { data: timezoneSettings, isLoading } = useQuery<UserTimezoneSettings>({
    queryKey: ["/api/user/timezone"],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Use user timezone if set, otherwise org timezone, otherwise browser timezone
  const effectiveTimezone = timezoneSettings?.timezone || timezoneSettings?.orgTimezone || BROWSER_TIMEZONE;
  const orgTimezone = timezoneSettings?.orgTimezone || BROWSER_TIMEZONE;
  const userTimezone = timezoneSettings?.timezone;
  
  // Expose whether we have real data yet
  const isReady = !isLoading && timezoneSettings !== undefined;

  /**
   * Format a date/time in the user's timezone
   */
  const formatDateTime = (date: Date | string, formatStr: string = "MMM d, yyyy h:mm a"): string => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      return formatInTimeZone(dateObj, effectiveTimezone, formatStr);
    } catch {
      return format(dateObj, formatStr);
    }
  };

  /**
   * Format just the date in user's timezone
   */
  const formatDate = (date: Date | string, formatStr: string = "MMM d, yyyy"): string => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      return formatInTimeZone(dateObj, effectiveTimezone, formatStr);
    } catch {
      return format(dateObj, formatStr);
    }
  };

  /**
   * Format just the time in user's timezone
   */
  const formatTime = (date: Date | string, formatStr: string = "h:mm a"): string => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      return formatInTimeZone(dateObj, effectiveTimezone, formatStr);
    } catch {
      return format(dateObj, formatStr);
    }
  };

  /**
   * Get relative time (e.g., "2 hours ago") - this works the same regardless of timezone
   */
  const formatRelative = (date: Date | string, addSuffix: boolean = true): string => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    return formatDistanceToNow(dateObj, { addSuffix });
  };

  /**
   * Check if a date is today in the user's timezone
   */
  const isTodayInUserTz = (date: Date | string): boolean => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      const zonedDate = toZonedTime(dateObj, effectiveTimezone);
      const zonedNow = toZonedTime(new Date(), effectiveTimezone);
      return isToday(zonedDate) || 
        (zonedDate.getFullYear() === zonedNow.getFullYear() &&
         zonedDate.getMonth() === zonedNow.getMonth() &&
         zonedDate.getDate() === zonedNow.getDate());
    } catch {
      return isToday(dateObj);
    }
  };

  /**
   * Check if a date is yesterday in the user's timezone
   */
  const isYesterdayInUserTz = (date: Date | string): boolean => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      const zonedDate = toZonedTime(dateObj, effectiveTimezone);
      return isYesterday(zonedDate);
    } catch {
      return isYesterday(dateObj);
    }
  };

  /**
   * Check if a date is tomorrow in the user's timezone
   */
  const isTomorrowInUserTz = (date: Date | string): boolean => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    try {
      const zonedDate = toZonedTime(dateObj, effectiveTimezone);
      return isTomorrow(zonedDate);
    } catch {
      return isTomorrow(dateObj);
    }
  };

  /**
   * Format a smart date display (Today, Yesterday, Tomorrow, or the date)
   */
  const formatSmartDate = (date: Date | string): string => {
    if (isTodayInUserTz(date)) return "Today";
    if (isYesterdayInUserTz(date)) return "Yesterday";
    if (isTomorrowInUserTz(date)) return "Tomorrow";
    return formatDate(date);
  };

  /**
   * Format with both user and org time for shared deadlines
   * Returns { userTime, orgTime, showBoth }
   */
  const formatDualTime = (date: Date | string, formatStr: string = "h:mm a z") => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    const userTimeFormatted = formatInTimeZone(dateObj, effectiveTimezone, formatStr);
    const orgTimeFormatted = formatInTimeZone(dateObj, orgTimezone, formatStr);
    
    // Only show both if they're different
    const showBoth = userTimezone && userTimezone !== orgTimezone;
    
    return {
      userTime: userTimeFormatted,
      orgTime: orgTimeFormatted,
      showBoth,
    };
  };

  return {
    // State
    isLoading,
    isReady,
    effectiveTimezone,
    orgTimezone,
    userTimezone,
    browserTimezone: BROWSER_TIMEZONE,
    // Formatters
    formatDateTime,
    formatDate,
    formatTime,
    formatRelative,
    formatSmartDate,
    formatDualTime,
    // Date checkers
    isTodayInUserTz,
    isYesterdayInUserTz,
    isTomorrowInUserTz,
  };
}
