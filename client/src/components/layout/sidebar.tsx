import { useState, useEffect, useCallback } from "react";
import { User, Team } from "@shared/schema";
import { cn } from "@/lib/utils";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { 
  Gauge, 
  Target, 
  FolderKanban, 
  CheckSquare, 
  Bug, 
  Users, 
  BarChart3, 
  Settings,
  MoreVertical,
  Menu,
  X,
  LogOut,
  Clock,
  ClipboardList,
  Newspaper,
  Calendar,
  Plus,
  Brain,
  Video,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Activity,
  GitBranch,
  Headphones,
  Shield,
  Film,
  PanelLeftClose,
  PanelLeft,
  LineChart as LineChartIcon,
  Award,
  Globe,
  Radio,
  Building2,
  Briefcase,
  Gamepad2,
  Key,
  BarChart2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface SidebarProps {
  user: User | null;
  teams: Team[];
  selectedTeamId: string;
  onTeamChange: (teamId: string) => void;
  isCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

// Section 1: EXECUTE - Daily work and task management
const getExecuteSection = (overdueTodosCount: number = 0, openIssuesCount: number = 0) => [
  { name: "My Day Zero", icon: Gauge, href: "/dashboard", count: null },
  { name: "Priorities", icon: Target, href: "/goals", count: null },
  { name: "Commitments", icon: CheckSquare, href: "/todos", count: overdueTodosCount > 0 ? overdueTodosCount : null, variant: overdueTodosCount > 0 ? "destructive" as const : "secondary" as const },
  { name: "Family Challenges", icon: Bug, href: "/issues", count: openIssuesCount > 0 ? openIssuesCount : null, variant: "destructive" as const },
  { 
    name: "Accounts", 
    icon: Building2, 
    href: "/accounts", 
    count: null,
    children: [
      { name: "Accounts Overview", icon: Building2, href: "/accounts" },
      { name: "My Accounts", icon: Briefcase, href: "/accounts/my" }
    ]
  },
  { name: "Daily Pulse", icon: Activity, href: "/daily-pulse", count: null },
  { name: "Family Health Dashboard", icon: ClipboardList, href: "/scorecards", count: null },
  { name: "Calendar", icon: Calendar, href: "/calendar", count: null },
  { name: "Game Plan", icon: Calendar, href: "/weekly-planning", count: null },
  { 
    name: "Timesheets", 
    icon: Clock, 
    href: "/timesheets",
    children: [
      { name: "Timesheets", icon: Clock, href: "/timesheets" },
      { name: "All Trackers", icon: Users, href: "/timesheets/all-trackers", adminOnly: true },
      { name: "User Dashboard", icon: BarChart2, href: "/admin/users-dashboard", adminOnly: true }
    ]
  },
];

// Section 3: STRATEGIZE - Goals, metrics, and planning
const getStrategizeSection = () => [
  { name: "Family Lead", icon: Shield, href: "/integrator", count: null },
  { name: "Insights", icon: LineChartIcon, href: "/insights", count: null },
  { name: "Family Blueprint", icon: TrendingUp, href: "/vision-map", count: null },
  { name: "Preloaded Year", icon: Calendar, href: "/preloaded-year", count: null },
  { name: "Process Mapper", icon: GitBranch, href: "/process-maps", count: null },
  { name: "Family Roles", icon: Users, href: "/accountability-chart" },
  { name: "Mission, Vision & Values", icon: Target, href: "/mission-vision-values" },
];

// Section 2: COLLABORATE - Communication and organization
const getCollaborateSection = (activeRoomsCount: number = 0, totalPeopleInRooms: number = 0) => [
  { name: "Meetings", icon: Video, href: "/meetings", count: null },
  { 
    name: "Rooms", 
    icon: Video, 
    href: "/rooms", 
    count: activeRoomsCount > 0 ? `${activeRoomsCount}/${totalPeopleInRooms}` : null, 
    variant: activeRoomsCount > 0 ? "success" as const : "secondary" as const,
    children: [
      { name: "Rooms", icon: Video, href: "/rooms" },
      { name: "Recordings", icon: Film, href: "/recordings" }
    ]
  },
  { name: "Team Talk", icon: Radio, href: "/team-talk", count: null },
  { name: "Knowledge Base", icon: Brain, href: "/knowledge-base" },
  { name: "Teams", icon: Users, href: "/teams" },
  { name: "Directory", icon: Users, href: "/directory" },
  { name: "People Analyzer", icon: Users, href: "/people-analyzer" },
  { name: "Badges", icon: Award, href: "/badges", adminOnly: true },
  { name: "Limitless", icon: Headphones, href: "/limitless", requiresLimitless: true },
  { 
    name: "Games", 
    icon: Gamepad2, 
    href: "/games", 
    count: null,
    children: [
      { name: "World at Work", icon: Globe, href: "/war-game" },
      { name: "Stock Market Player", icon: TrendingUp, href: "/games/stock-market" }
    ]
  },
  { name: "Headlines", icon: Newspaper, href: "/headlines", count: null },
];

// Section 4: SETTINGS - Configuration
const getSettingsSection = () => [
  { name: "Settings", icon: Settings, href: "/settings" },
  { name: "API", icon: Key, href: "/api-docs" },
];

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

export default function Sidebar({ user, teams, selectedTeamId, onTeamChange, isCollapsed: controlledCollapsed, onCollapsedChange }: SidebarProps) {
  const [location, setLocation] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showCreateAccountDialog, setShowCreateAccountDialog] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountDescription, setNewAccountDescription] = useState("");
  const selectedTeam = teams?.find(team => team.id === selectedTeamId);
  const { logoutMutation } = useAuth();
  const queryClient = useQueryClient();
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem('sidebar-expanded-menus');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  
  // Sidebar collapse state - use controlled prop if provided, otherwise manage internally
  const [internalCollapsed, setInternalCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      return stored === 'true';
    }
    return false;
  });
  
  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  
  const toggleCollapsed = useCallback(() => {
    const newValue = !isCollapsed;
    if (onCollapsedChange) {
      onCollapsedChange(newValue);
    } else {
      setInternalCollapsed(newValue);
    }
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(newValue));
  }, [isCollapsed, onCollapsedChange]);
  
  // Keyboard shortcut: Cmd/Ctrl + \ (backslash) to toggle sidebar
  // Using backslash as it's a common sidebar toggle in IDEs and doesn't conflict with browser shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
        event.preventDefault();
        toggleCollapsed();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleCollapsed]);

  // Persist expanded menus to localStorage so they survive page navigation
  useEffect(() => {
    try {
      localStorage.setItem('sidebar-expanded-menus', JSON.stringify(expandedMenus));
    } catch {
    }
  }, [expandedMenus]);

  // Fetch dashboard stats to get overdue todos count.
  // Key includes the active companyId so an org switch can't render the prior
  // org's cached stats while the refetch is in flight; server also rejects
  // requests that don't match the session's active company with a 409.
  const { data: dashboardStats } = useQuery({
    queryKey: ["/api/dashboard/stats", selectedTeamId, user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/dashboard/stats/${selectedTeamId}${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: !!selectedTeamId && !!user?.companyId,
  });

  // Fetch room presence data to show who's in rooms. Keyed/guarded by
  // companyId for the same reason as dashboard stats.
  const { data: roomPresenceData } = useQuery({
    queryKey: ["/api/rooms/presence", user?.companyId],
    queryFn: async () => {
      const res = await apiRequest(
        "GET",
        `/api/rooms/presence${user?.companyId ? `?companyId=${user.companyId}` : ""}`
      );
      return res.json();
    },
    enabled: !!user?.companyId,
    refetchInterval: 10000,
  });

  // Calculate active rooms count and total people in rooms
  const activeRoomsCount = (roomPresenceData as any[])?.filter((room: any) => 
    room.isActive && (room.participants?.length || 0) > 0
  ).length || 0;
  
  const totalPeopleInRooms = (roomPresenceData as any[])?.reduce((total: number, room: any) => {
    return total + (room.participants?.length || 0);
  }, 0) || 0;

  // Fetch all companies that the user has access to
  const { data: companies = [] } = useQuery({
    queryKey: ["/api/companies"],
  }) as { data: any[] };

  // Fetch Limitless settings to check if integration is connected
  const { data: limitlessSettings } = useQuery({
    queryKey: ["/api/limitless/settings"],
  });
  const isLimitlessConnected = (limitlessSettings as any)?.connected || false;

  const executeSection = getExecuteSection(
    (dashboardStats as any)?.overdueTodos || 0,
    (dashboardStats as any)?.openIssues || 0
  );
  const collaborateSection = getCollaborateSection(activeRoomsCount, totalPeopleInRooms);
  const strategizeSection = getStrategizeSection();
  const settingsSection = getSettingsSection();

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const createAccountMutation = useMutation({
    mutationFn: async (accountData: { name: string }) => {
      return apiRequest("POST", "/api/create-organization", accountData);
    },
    onSuccess: () => {
      // The endpoint already switches the user to the new company
      // So we just need to invalidate all queries to refresh the UI
      queryClient.invalidateQueries();
      setShowCreateAccountDialog(false);
      setNewAccountName("");
      setNewAccountDescription("");
    },
  });

  const handleCreateAccount = () => {
    if (!newAccountName.trim()) return;
    createAccountMutation.mutate({
      name: newAccountName,
    });
  };

  const handleCompanySwitch = async (companyId: string) => {
    try {
      // 1. Switch on the server first so subsequent requests see the new company
      await apiRequest("POST", "/api/switch-company", { companyId });

      // 2. Refresh the cached user so anything keyed off user.companyId sees the
      //    new value before team-scoped queries are allowed to refetch.
      await queryClient.refetchQueries({ queryKey: ["/api/user"] });

      // 3. Clear team selection (both per-company and legacy) for the OLD company
      //    so no team-scoped request can fire with a team id from the previous org
      //    while the team list is reloading. The new company's saved team (if any)
      //    will be restored by TeamContext via the company-change effect.
      try {
        localStorage.removeItem('selectedTeamId');
      } catch {
        // ignore
      }

      // 4. Drop all cached company-scoped data and refetch
      queryClient.removeQueries();
      queryClient.invalidateQueries();
    } catch (error) {
      console.error('Failed to switch company:', error);
    }
  };

  const handleCompanyChange = (value: string) => {
    if (value === "create-new") {
      setShowCreateAccountDialog(true);
    } else if (value !== user?.companyId) {
      handleCompanySwitch(value);
    }
  };

  return (
    <>
      {/* Mobile Menu Button */}
      <div className="lg:hidden fixed top-[18px] left-4 z-[60]">
        <Button 
          variant="ghost" 
          size="icon"
          onClick={() => setIsMobileMenuOpen(true)}
          data-testid="button-mobile-menu"
          className="h-8 w-8 text-card-foreground hover:bg-muted/50"
        >
          <Menu className="h-4 w-4" />
        </Button>
      </div>

      {/* Desktop Sidebar */}
      <div 
        className={cn(
          "hidden lg:flex bg-card border-r border-border flex-col h-screen overflow-hidden transition-all duration-300 ease-in-out",
          isCollapsed ? "w-16" : "w-64"
        )}
      >
        <div className="flex-1 overflow-auto">
          <SidebarContent 
            user={user}
            teams={teams}
            companies={companies}
            selectedTeam={selectedTeam}
            selectedTeamId={selectedTeamId}
            onTeamChange={onTeamChange}
            executeSection={executeSection}
            strategizeSection={strategizeSection}
            collaborateSection={collaborateSection}
            settingsSection={settingsSection}
            getUserInitials={getUserInitials}
            handleCompanyChange={handleCompanyChange}
            logoutMutation={logoutMutation}
            closeMobileMenu={closeMobileMenu}
            expandedMenus={expandedMenus}
            setExpandedMenus={setExpandedMenus}
            isCollapsed={isCollapsed}
            toggleCollapsed={toggleCollapsed}
            isLimitlessConnected={isLimitlessConnected}
          />
        </div>
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] bg-black/50" onClick={closeMobileMenu}>
          <div 
            className="fixed left-0 top-0 h-full w-72 max-w-[85vw] bg-card border-r border-border flex flex-col overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Close Button */}
            <div className="flex justify-end p-3 border-b border-border flex-shrink-0">
              <Button 
                variant="ghost" 
                size="icon"
                onClick={closeMobileMenu}
                data-testid="button-close-mobile-menu"
                className="h-8 w-8"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-auto">
              <SidebarContent 
                user={user}
                teams={teams}
                companies={companies}
                selectedTeam={selectedTeam}
                selectedTeamId={selectedTeamId}
                onTeamChange={onTeamChange}
                executeSection={executeSection}
                strategizeSection={strategizeSection}
                collaborateSection={collaborateSection}
                settingsSection={settingsSection}
                getUserInitials={getUserInitials}
                handleCompanyChange={handleCompanyChange}
                logoutMutation={logoutMutation}
                closeMobileMenu={closeMobileMenu}
                expandedMenus={expandedMenus}
                setExpandedMenus={setExpandedMenus}
                isLimitlessConnected={isLimitlessConnected}
              />
            </div>
          </div>
        </div>
      )}

      {/* Create New Account Dialog */}
      <Dialog open={showCreateAccountDialog} onOpenChange={setShowCreateAccountDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Account</DialogTitle>
            <DialogDescription>
              Start a new organization account. You'll be the admin of this account.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="account-name" className="text-right">
                Name
              </Label>
              <Input
                id="account-name"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                placeholder="Company name"
                className="col-span-3"
                data-testid="input-account-name"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="account-description" className="text-right">
                Description
              </Label>
              <Input
                id="account-description"
                value={newAccountDescription}
                onChange={(e) => setNewAccountDescription(e.target.value)}
                placeholder="Brief description (optional)"
                className="col-span-3"
                data-testid="input-account-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreateAccountDialog(false)}
              data-testid="button-cancel-create-account"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateAccount}
              disabled={!newAccountName.trim() || createAccountMutation.isPending}
              data-testid="button-create-account"
            >
              {createAccountMutation.isPending ? "Creating..." : "Create Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Move SidebarContent outside as a separate component to prevent re-creation
function SidebarContent({
  user,
  teams,
  companies,
  selectedTeam,
  selectedTeamId,
  onTeamChange,
  executeSection,
  strategizeSection,
  collaborateSection,
  settingsSection,
  getUserInitials,
  handleCompanyChange,
  logoutMutation,
  closeMobileMenu,
  expandedMenus,
  setExpandedMenus,
  isCollapsed,
  toggleCollapsed,
  isLimitlessConnected
}: {
  user: any;
  teams: any[];
  companies: any[];
  selectedTeam: any;
  selectedTeamId: string;
  onTeamChange: (teamId: string) => void;
  executeSection: any[];
  strategizeSection: any[];
  collaborateSection: any[];
  settingsSection: any[];
  getUserInitials: (name: string) => string;
  handleCompanyChange: (value: string) => void;
  logoutMutation: any;
  closeMobileMenu: () => void;
  expandedMenus: Record<string, boolean>;
  setExpandedMenus: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  isCollapsed?: boolean;
  toggleCollapsed?: () => void;
  isLimitlessConnected: boolean;
}) {
  const [location] = useLocation();

  return (
    <div className="flex flex-col h-full">
      {/* Company Header */}
      <div className={cn("border-b border-border", isCollapsed ? "p-2" : "p-3 sm:p-4")}>
        <div className={cn("flex items-center", isCollapsed ? "justify-center" : "justify-between")}>
          <Link 
            href="/dashboard" 
            className={cn(
              "flex items-center hover:opacity-80 transition-opacity cursor-pointer",
              isCollapsed ? "justify-center" : "space-x-2 sm:space-x-3"
            )}
            onClick={closeMobileMenu}
            data-testid="logo-dashboard-link"
          >
            <div className="w-9 h-9 bg-black flex items-center justify-center border-2 border-black flex-shrink-0">
              <div className="w-7 h-7 border-2 border-white flex items-center justify-center bg-black">
                <span className="text-white font-bold text-lg">0</span>
              </div>
            </div>
            {!isCollapsed && (
              <div>
                <div className="font-semibold text-card-foreground leading-none">Family OS</div>
                <div className="text-[10px] text-muted-foreground tracking-wider">FAMILY OPERATING SYSTEM</div>
              </div>
            )}
          </Link>
          {/* Collapse Toggle Button - only show on desktop when expanded */}
          {toggleCollapsed && !isCollapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              className="hidden lg:flex h-8 w-8 text-muted-foreground hover:text-foreground"
              data-testid="button-collapse-sidebar"
              title="Collapse sidebar (Ctrl+\)"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
        </div>
        {/* Expand button when collapsed */}
        {toggleCollapsed && isCollapsed && (
          <div className="hidden lg:flex justify-center mt-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              data-testid="button-expand-sidebar"
              title="Expand sidebar (Ctrl+\)"
            >
              <PanelLeft className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Team Selector - Only show on mobile (desktop shows in header bar) */}
      <div className="hidden p-3 sm:p-4 border-b border-border">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Current Team
        </label>
        <div className="mt-2">
          <Select value={selectedTeamId || ""} onValueChange={onTeamChange}>
            <SelectTrigger data-testid="select-team" className="w-full">
              <SelectValue placeholder="Select a team">
                {selectedTeamId === "ALL" ? "🏢 All Teams" : selectedTeam?.name || "Select a team"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" data-testid="team-option-all">
                <span className="font-medium">🏢 All Teams</span>
              </SelectItem>
              {(teams ?? []).map((team) => (
                <SelectItem key={team.id} value={team.id} data-testid={`team-option-${team.id}`}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Navigation */}
      <nav className={cn("flex-1", isCollapsed ? "p-2" : "p-3 sm:p-4")}>
        {/* Helper to render nav items */}
        {(() => {
          const renderNavItem = (item: any) => {
            const Icon = item.icon;
            const isActive = location === item.href;
            const hasChildren = item.children && item.children.length > 0;
            const isExpanded = expandedMenus[item.name];
            const hasActiveChild = hasChildren && item.children.some((child: any) => location === child.href);
            
            // Auto-expand Goals menu when on Goals or Vision Map pages
            if (item.name === "Goals" && (location === "/goals" || location === "/vision-map") && !isExpanded) {
              setExpandedMenus(prev => ({ ...prev, [item.name]: true }));
            }

            // Auto-expand Timesheets menu when on any Timesheets child page
            if (item.name === "Timesheets" && hasActiveChild && !isExpanded) {
              setExpandedMenus(prev => ({ ...prev, [item.name]: true }));
            }

            // Filter items based on permissions
            if ('adminOnly' in item && item.adminOnly && user?.role !== 'company_admin' && user?.role !== 'super_admin') {
              return null;
            }
            if ('requiresLimitless' in item && item.requiresLimitless && !isLimitlessConnected) {
              return null;
            }

            return (
              <div key={item.name}>
                {hasChildren ? (
                  <div>
                    {isCollapsed ? (
                      <Link
                        href={item.href}
                        className={cn(
                          "flex items-center justify-center p-2 rounded-md transition-colors",
                          (isActive || hasActiveChild)
                            ? "bg-primary text-primary-foreground"
                            : "text-card-foreground hover:bg-accent hover:text-accent-foreground"
                        )}
                        data-testid={`nav-${item.name.toLowerCase()}`}
                        onClick={closeMobileMenu}
                        title={item.name}
                      >
                        <Icon className="w-5 h-5" />
                        {item.count !== null && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 bg-destructive rounded-full" />
                        )}
                      </Link>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setExpandedMenus(prev => ({ ...prev, [item.name]: !prev[item.name] }));
                          }}
                          className={cn(
                            "w-full flex items-center space-x-3 px-3 py-2 rounded-md transition-colors text-left",
                            (isActive || hasActiveChild)
                              ? "bg-primary text-primary-foreground"
                              : "text-card-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                          data-testid={`nav-${item.name.toLowerCase()}`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="font-medium flex-1">{item.name}</span>
                          {item.count !== null && (
                            <Badge 
                              variant={item.variant || "secondary"} 
                              className="mr-2"
                              data-testid={`badge-${item.name.toLowerCase()}-count`}
                            >
                              {item.count}
                            </Badge>
                          )}
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                        
                        {isExpanded && (
                          <div className="ml-6 mt-1 space-y-1">
                            {item.children
                              .filter((child: any) => !child.adminOnly || user?.role === 'company_admin' || user?.role === 'super_admin')
                              .map((child: any) => {
                              const ChildIcon = child.icon;
                              const isChildActive = location === child.href;
                              return (
                                <Link
                                  key={child.name}
                                  href={child.href}
                                  className={cn(
                                    "flex items-center space-x-3 px-3 py-2 rounded-md transition-colors text-sm",
                                    isChildActive
                                      ? "bg-accent text-accent-foreground"
                                      : "text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground"
                                  )}
                                  data-testid={`nav-${child.name.toLowerCase().replace(/\s+/g, '-')}`}
                                  onClick={closeMobileMenu}
                                >
                                  <ChildIcon className="w-4 h-4" />
                                  <span>{child.name}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <Link
                    href={item.href}
                    className={cn(
                      "flex items-center rounded-md transition-colors",
                      isCollapsed ? "justify-center p-2" : "space-x-3 px-3 py-2",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-card-foreground hover:bg-accent hover:text-accent-foreground"
                    )}
                    data-testid={`nav-${item.name.toLowerCase()}`}
                    onClick={closeMobileMenu}
                    title={isCollapsed ? item.name : undefined}
                  >
                    <Icon className={cn(isCollapsed ? "w-5 h-5" : "w-4 h-4")} />
                    {!isCollapsed && (
                      <>
                        <span className="font-medium">{item.name}</span>
                        {item.count !== null && (
                          <Badge 
                            variant={item.variant || "secondary"} 
                            className="ml-auto"
                            data-testid={`badge-${item.name.toLowerCase()}-count`}
                          >
                            {item.count}
                          </Badge>
                        )}
                      </>
                    )}
                  </Link>
                )}
              </div>
            );
          };

          const renderSection = (title: string, items: any[], showBorder: boolean = false) => (
            <div className={showBorder ? "mt-4 pt-4 border-t border-border" : ""}>
              {!isCollapsed && (
                <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">
                  {title}
                </div>
              )}
              <div className={cn("space-y-1", isCollapsed && "space-y-2")}>
                {items.map(renderNavItem)}
              </div>
            </div>
          );

          return (
            <>
              {renderSection("Execute", executeSection)}
              {renderSection("Collaborate", collaborateSection, true)}
              {renderSection("Strategize", strategizeSection, true)}
              {renderSection("Settings", settingsSection, true)}
            </>
          );
        })()}

        {/* Super Admin Section - Only for cory@webware.io */}
        {user?.username === "cory@webware.io" && (
          <div className="mt-8">
            {!isCollapsed && (
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                <Shield className="w-3 h-3 text-destructive" />
                Super Admin
              </div>
            )}
            <div className={cn("space-y-1", isCollapsed && "space-y-2")}>
              <Link
                href="/admin/accounts"
                className={cn(
                  "flex items-center rounded-md transition-colors",
                  isCollapsed ? "justify-center p-2" : "space-x-3 px-3 py-2",
                  location === "/admin/accounts"
                    ? "bg-destructive text-destructive-foreground"
                    : "text-card-foreground hover:bg-accent hover:text-accent-foreground"
                )}
                data-testid="nav-admin-accounts"
                onClick={closeMobileMenu}
                title={isCollapsed ? "Family OS Accounts" : undefined}
              >
                <Shield className={cn(isCollapsed ? "w-5 h-5" : "w-4 h-4")} />
                {!isCollapsed && <span>Family OS Accounts</span>}
              </Link>
            </div>
          </div>
        )}

        {/* Organization Switcher - Hide when collapsed */}
        {!isCollapsed && (
          <div className="mt-auto pt-4 border-t border-border">
            <Select value={user?.companyId || "default"} onValueChange={handleCompanyChange}>
              <SelectTrigger className="w-full" data-testid="select-company">
                <SelectValue placeholder="Select organization" />
              </SelectTrigger>
              <SelectContent>
                {(companies ?? []).map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.name}
                  </SelectItem>
                ))}
                <SelectItem value="create-new" className="text-blue-600 font-medium" data-testid="create-new-account">
                  <div className="flex items-center space-x-2">
                    <Plus className="h-4 w-4" />
                    <span>Create New Account</span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </nav>

      {/* User Profile */}
      <div className={cn("border-t border-border", isCollapsed ? "p-2" : "p-4")}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center overflow-hidden" title={user?.name || "User"}>
              {user?.profilePhotoPath ? (
                <img
                  src={user.profilePhotoPath}
                  alt={user?.name || "User"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-primary-foreground font-medium text-sm">
                  {user?.name ? getUserInitials(user.name) : "??"}
                </span>
              )}
            </div>
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              data-testid="button-logout-collapsed"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center space-x-3 mb-3">
              <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center overflow-hidden">
                {user?.profilePhotoPath ? (
                  <img
                    src={user.profilePhotoPath}
                    alt={user?.name || "User"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-primary-foreground font-medium text-sm">
                    {user?.name ? getUserInitials(user.name) : "??"}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-card-foreground truncate" data-testid="text-user-name">
                  {user?.name || "Unknown User"}
                </div>
                <div className="text-xs text-muted-foreground truncate" data-testid="text-user-role">
                  {user?.role?.replace('_', ' ') || "Member"}
                </div>
              </div>
              {/* Desktop: Keep dropdown menu */}
              <div className="hidden lg:block">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="p-2 min-h-[44px] min-w-[44px] touch-manipulation" 
                      data-testid="button-user-menu"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem 
                      onClick={() => logoutMutation.mutate()}
                      disabled={logoutMutation.isPending}
                      className="cursor-pointer touch-manipulation"
                      data-testid="button-logout-desktop"
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      {logoutMutation.isPending ? 'Signing out...' : 'Sign out'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            
            {/* Mobile: Direct logout button */}
            <div className="lg:hidden">
              <Button 
                variant="outline" 
                onClick={() => {
                  logoutMutation.mutate();
                  closeMobileMenu();
                }}
                disabled={logoutMutation.isPending}
                className="w-full h-11 text-base font-medium touch-manipulation"
                data-testid="button-logout-mobile"
              >
                <LogOut className="mr-2 h-4 w-4" />
                {logoutMutation.isPending ? 'Signing out...' : 'Sign out'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}