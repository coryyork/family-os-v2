import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { 
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerClose
} from "@/components/ui/drawer";
import { Search, Target, CheckCircle2, AlertCircle, Newspaper, Book, Clock, X, Command } from "lucide-react";
import { useLocation } from "wouter";
import { format } from "date-fns";

interface SearchResult {
  id: string;
  type: 'goal' | 'todo' | 'issue' | 'headline' | 'knowledge';
  title: string;
  description?: string;
  assignee?: { id: string; name: string; };
  team?: { id: string; name: string; };
  status?: string;
  priority?: string;
  dueDate?: Date;
  createdAt: Date;
}

interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
}

interface SuperSearchProps {
  className?: string;
  variant?: 'default' | 'icon';
}

const getTypeIcon = (type: string) => {
  switch (type) {
    case 'goal':
      return <Target className="w-4 h-4" />;
    case 'todo':
      return <CheckCircle2 className="w-4 h-4" />;
    case 'issue':
      return <AlertCircle className="w-4 h-4" />;
    case 'headline':
      return <Newspaper className="w-4 h-4" />;
    case 'knowledge':
      return <Book className="w-4 h-4" />;
    default:
      return <Search className="w-4 h-4" />;
  }
};

const getTypeColor = (type: string) => {
  switch (type) {
    case 'goal':
      return 'text-blue-600 dark:text-blue-400';
    case 'todo':
      return 'text-green-600 dark:text-green-400';
    case 'issue':
      return 'text-red-600 dark:text-red-400';
    case 'headline':
      return 'text-purple-600 dark:text-purple-400';
    case 'knowledge':
      return 'text-orange-600 dark:text-orange-400';
    default:
      return 'text-gray-600 dark:text-gray-400';
  }
};

const formatStatus = (status: string) => {
  return status
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const getNavigationPath = (result: SearchResult) => {
  switch (result.type) {
    case 'goal':
      return `/goals/${result.id}`;
    case 'todo':
      return `/todos/${result.id}`;
    case 'issue':
      return `/issues/${result.id}`;
    case 'headline':
      return `/headlines`;
    case 'knowledge':
      return `/knowledge-base`;
    default:
      return '/';
  }
};

// Hook to detect mobile breakpoint
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkIsMobile = () => {
      setIsMobile(window.innerWidth < 640); // sm breakpoint
    };
    
    checkIsMobile();
    window.addEventListener('resize', checkIsMobile);
    return () => window.removeEventListener('resize', checkIsMobile);
  }, []);
  
  return isMobile;
}

export function SuperSearch({ className, variant = 'default' }: SuperSearchProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const [, navigate] = useLocation();
  const isMobile = useIsMobile();

  // Debounced search query
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: searchResults, isLoading } = useQuery<SearchResponse>({
    queryKey: [`/api/search?q=${encodeURIComponent(debouncedQuery)}`],
    enabled: debouncedQuery.trim().length >= 2,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const results = searchResults?.results || [];

  // Handle keyboard shortcut to open search (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || results.length === 0) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => Math.min(prev + 1, results.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => Math.max(prev - 1, -1));
          break;
        case 'Enter':
          e.preventDefault();
          if (selectedIndex >= 0 && results[selectedIndex]) {
            handleResultClick(results[selectedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsOpen(false);
          setSelectedIndex(-1);
          searchRef.current?.blur();
          break;
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, results, selectedIndex]);


  const handleResultClick = (result: SearchResult) => {
    navigate(getNavigationPath(result));
    setQuery('');
    setIsOpen(false);
    setSelectedIndex(-1);
    searchRef.current?.blur();
    mobileSearchRef.current?.blur();
  };

  const handleMobileFocus = () => {
    if (isMobile) {
      setIsOpen(true);
      // Auto-focus mobile search input when drawer opens
      setTimeout(() => {
        mobileSearchRef.current?.focus();
      }, 100);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setSelectedIndex(-1);
  };

  const handleMobileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setSelectedIndex(-1);
  };

  const closeSearch = () => {
    setIsOpen(false);
    setSelectedIndex(-1);
    setQuery('');
  };

  // Reset query when dialog closes
  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  // Mobile search result component
  const MobileSearchResult = ({ result, index }: { result: SearchResult; index: number }) => (
    <div
      className={`p-4 cursor-pointer transition-colors active:bg-accent/50 ${
        index === selectedIndex ? 'bg-accent/50' : ''
      }`}
      onClick={() => handleResultClick(result)}
      data-testid={`result-${result.type}-${result.id}`}
    >
      <div className="flex items-start gap-4">
        <div className={`flex-shrink-0 mt-1 font-bold ${getTypeColor(result.type)}`}>
          {getTypeIcon(result.type)}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start gap-3">
            <h4 className="font-semibold text-lg text-foreground leading-tight flex-1 min-w-0 truncate">
              {result.title}
            </h4>
            <Badge 
              variant="outline" 
              className="text-sm font-medium capitalize flex-shrink-0"
            >
              {result.type}
            </Badge>
          </div>

          {result.status && (
            <Badge variant="secondary" className="text-sm font-medium">
              {formatStatus(result.status)}
            </Badge>
          )}

          {result.description && (
            <p className="text-base text-foreground/90 line-clamp-2 leading-relaxed">
              {result.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 text-base text-foreground/90 font-medium">
            {result.team && <span>{result.team.name}</span>}
            {result.assignee && <span>{result.assignee.name}</span>}
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {format(new Date(result.createdAt), 'MMM d, yyyy')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  // Desktop search result component (optimized)
  const DesktopSearchResult = ({ result, index }: { result: SearchResult; index: number }) => (
    <div
      className={`p-5 cursor-pointer transition-colors hover:bg-accent/30 ${
        index === selectedIndex ? 'bg-accent/30' : ''
      }`}
      onClick={() => handleResultClick(result)}
      data-testid={`result-${result.type}-${result.id}`}
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className={`flex-shrink-0 ${getTypeColor(result.type)}`}>
            {getTypeIcon(result.type)}
          </div>
          <h4 className="font-semibold text-lg text-foreground flex-1 min-w-0 truncate">
            {result.title}
          </h4>
        </div>

        <div className="flex items-center gap-2 pl-7">
          <Badge variant="outline" className="text-sm capitalize">
            {result.type}
          </Badge>
          {result.status && (
            <Badge variant="secondary" className="text-sm">
              {formatStatus(result.status)}
            </Badge>
          )}
        </div>

        {result.description && (
          <p className="text-base text-foreground/70 pl-7 line-clamp-1">
            {result.description}
          </p>
        )}

        <div className="flex items-center gap-4 text-sm text-foreground/60 pl-7">
          {result.team && <span>{result.team.name}</span>}
          {result.assignee && <span>• {result.assignee.name}</span>}
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {format(new Date(result.createdAt), 'MMM d, yyyy')}
          </span>
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {/* Mobile Search Trigger */}
        {variant === 'icon' ? (
          <Button
            variant="outline"
            size="sm"
            className={className}
            onClick={() => setIsOpen(true)}
            data-testid="button-open-search"
          >
            <Search className="w-4 h-4" />
          </Button>
        ) : (
          <div className={`w-full ${className}`}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                ref={searchRef}
                type="text"
                placeholder="Search goals, todos, issues..."
                value=""
                onFocus={handleMobileFocus}
                className="pl-10 pr-4 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-border/50 focus:border-primary/50 text-base"
                data-testid="input-super-search"
                readOnly
              />
            </div>
          </div>
        )}

        {/* Mobile Search Drawer */}
        <Drawer open={isOpen} onOpenChange={setIsOpen}>
          <DrawerContent className="h-[85vh] flex flex-col">
            <DrawerHeader className="flex flex-row items-center justify-between p-4 pb-2">
              <DrawerTitle className="text-lg font-semibold">Search</DrawerTitle>
              <DrawerClose asChild>
                <Button variant="ghost" size="sm" onClick={closeSearch}>
                  <X className="h-4 w-4" />
                </Button>
              </DrawerClose>
            </DrawerHeader>
            
            <div className="px-4 pb-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  ref={mobileSearchRef}
                  type="text"
                  placeholder="Search goals, todos, issues..."
                  value={query}
                  onChange={handleMobileInputChange}
                  className="pl-10 pr-4 text-base h-12"
                  data-testid="input-mobile-search"
                  autoFocus
                />
              </div>
            </div>

            <ScrollArea className="flex-1 px-2">
              {isLoading && (
                <div className="p-8 text-center text-muted-foreground">
                  <Search className="w-8 h-8 mx-auto mb-3 animate-spin" />
                  <p className="text-base">Searching...</p>
                </div>
              )}

              {!isLoading && debouncedQuery.trim().length < 2 && (
                <div className="p-8 text-center text-muted-foreground">
                  <p className="text-base">Type at least 2 characters to search...</p>
                </div>
              )}

              {!isLoading && debouncedQuery.trim().length >= 2 && results.length === 0 && (
                <div className="p-8 text-center text-muted-foreground">
                  <p className="text-base">No results found for "{debouncedQuery}"</p>
                </div>
              )}

              {!isLoading && results.length > 0 && (
                <div className="divide-y divide-border">
                  {results.map((result: SearchResult, index: number) => (
                    <MobileSearchResult
                      key={`${result.type}-${result.id}`}
                      result={result}
                      index={index}
                    />
                  ))}

                  {results.length > 0 && searchResults?.totalCount && (searchResults as any).totalCount > results.length && (
                    <div className="p-4 text-center text-sm text-muted-foreground border-t border-border">
                      Showing {results.length} of {(searchResults as any).totalCount} results
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>

            {/* Safe area bottom padding */}
            <div className="h-[env(safe-area-inset-bottom)] bg-background" />
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  // Desktop presentation - button that opens dialog
  return (
    <>
      {variant === 'icon' ? (
        <Button
          variant="outline"
          size="sm"
          className={className}
          onClick={() => setIsOpen(true)}
          data-testid="button-open-search"
        >
          <Search className="w-4 h-4" />
        </Button>
      ) : (
        <Button
          variant="outline"
          className={`w-full max-w-md justify-start text-left font-normal text-muted-foreground ${className}`}
          onClick={() => setIsOpen(true)}
          data-testid="button-open-search"
        >
          <Search className="w-4 h-4 mr-2" />
          <span>Search goals, todos, issues...</span>
          <kbd className="pointer-events-none ml-auto inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
            <Command className="w-3 h-3" />K
          </kbd>
        </Button>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-3xl p-0">
          <DialogHeader className="px-6 pt-6 pb-4">
            <DialogTitle className="sr-only">Search</DialogTitle>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-5 h-5" />
              <Input
                ref={searchRef}
                type="text"
                placeholder="Search goals, todos, issues..."
                value={query}
                onChange={handleInputChange}
                className="pl-10 pr-4 h-12 text-base"
                data-testid="input-super-search"
                autoFocus
              />
            </div>
          </DialogHeader>

          <ScrollArea className="max-h-[500px]">
            {isLoading && (
              <div className="p-8 text-center text-muted-foreground">
                <Search className="w-8 h-8 mx-auto mb-3 animate-spin" />
                <p>Searching...</p>
              </div>
            )}

            {!isLoading && debouncedQuery.trim().length < 2 && (
              <div className="p-8 text-center text-muted-foreground">
                <p>Type at least 2 characters to search...</p>
              </div>
            )}

            {!isLoading && debouncedQuery.trim().length >= 2 && results.length === 0 && (
              <div className="p-8 text-center text-muted-foreground">
                <p>No results found for "{debouncedQuery}"</p>
              </div>
            )}

            {!isLoading && results.length > 0 && (
              <div className="divide-y divide-border">
                {results.map((result: SearchResult, index: number) => (
                  <DesktopSearchResult
                    key={`${result.type}-${result.id}`}
                    result={result}
                    index={index}
                  />
                ))}

                {results.length > 0 && searchResults?.totalCount && (searchResults as any).totalCount > results.length && (
                  <div className="p-4 text-center text-sm text-muted-foreground border-t border-border">
                    Showing {results.length} of {(searchResults as any).totalCount} results
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}