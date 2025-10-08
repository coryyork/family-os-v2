import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerClose
} from "@/components/ui/drawer";
import { Search, Target, CheckCircle2, AlertCircle, Newspaper, Book, Clock, X } from "lucide-react";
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

interface SuperSearchProps {
  className?: string;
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
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
    case 'todo':
      return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
    case 'issue':
      return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
    case 'headline':
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300';
    case 'knowledge':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300';
    default:
      return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300';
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

export function SuperSearch({ className }: SuperSearchProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [, navigate] = useLocation();
  const isMobile = useIsMobile();

  // Debounced search query
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: searchResults, isLoading } = useQuery({
    queryKey: [`/api/search?q=${encodeURIComponent(debouncedQuery)}`],
    enabled: debouncedQuery.trim().length >= 2,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const results = searchResults?.results || [];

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

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchRef.current && !searchRef.current.contains(e.target as Node) &&
        resultsRef.current && !resultsRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setSelectedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleResultClick = (result: SearchResult) => {
    navigate(getNavigationPath(result));
    setQuery('');
    setIsOpen(false);
    setSelectedIndex(-1);
    searchRef.current?.blur();
    mobileSearchRef.current?.blur();
  };

  const handleFocus = () => {
    setIsOpen(true);
    if (results.length > 0) {
      setSelectedIndex(-1);
    }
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
    if (e.target.value.trim().length >= 2) {
      setIsOpen(true);
    } else if (!isMobile) {
      setIsOpen(false);
    }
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

  // Mobile search result component
  const MobileSearchResult = ({ result, index }: { result: SearchResult; index: number }) => (
    <div
      className={`p-6 cursor-pointer transition-colors active:bg-muted/80 ${
        index === selectedIndex ? 'bg-muted' : ''
      } min-h-[64px] flex items-center`}
      onClick={() => handleResultClick(result)}
      data-testid={`result-${result.type}-${result.id}`}
    >
      <div className="flex items-center gap-4 w-full">
        <div className="flex-shrink-0">
          {getTypeIcon(result.type)}
        </div>
        
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-medium text-base text-foreground truncate">
              {result.title}
            </h4>
            <Badge 
              variant="secondary" 
              className={`text-xs capitalize flex-shrink-0 ${getTypeColor(result.type)}`}
            >
              {result.type}
            </Badge>
          </div>

          {result.description && (
            <p className="text-sm text-muted-foreground line-clamp-1 mb-2">
              {result.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {result.team && (
              <span className="truncate">
                Team: {result.team.name}
              </span>
            )}
            {result.assignee && (
              <span className="truncate">
                {result.assignee.name}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {format(new Date(result.createdAt), 'MMM d')}
            </span>
          </div>
        </div>

        {result.status && (
          <Badge variant="outline" className="text-xs flex-shrink-0 capitalize">
            {formatStatus(result.status)}
          </Badge>
        )}
      </div>
    </div>
  );

  // Desktop search result component (optimized)
  const DesktopSearchResult = ({ result, index }: { result: SearchResult; index: number }) => (
    <div
      className={`p-3 cursor-pointer transition-colors hover:bg-muted/50 ${
        index === selectedIndex ? 'bg-muted' : ''
      }`}
      onClick={() => handleResultClick(result)}
      data-testid={`result-${result.type}-${result.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="flex-shrink-0 mt-0.5">
            {getTypeIcon(result.type)}
          </div>
          
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-medium text-sm text-foreground truncate">
                {result.title}
              </h4>
              <Badge 
                variant="secondary" 
                className={`text-xs capitalize flex-shrink-0 ${getTypeColor(result.type)}`}
              >
                {result.type}
              </Badge>
            </div>

            {result.description && (
              <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                {result.description}
              </p>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {result.team && (
                <span className="truncate">
                  Team: {result.team.name}
                </span>
              )}
              {result.assignee && result.team && (
                <span className="text-muted-foreground/50">•</span>
              )}
              {result.assignee && (
                <span className="truncate">
                  {result.assignee.name}
                </span>
              )}
              {(result.team || result.assignee) && (
                <span className="text-muted-foreground/50">•</span>
              )}
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {format(new Date(result.createdAt), 'MMM d')}
              </span>
            </div>
          </div>
        </div>

        {result.status && (
          <Badge variant="outline" className="text-xs flex-shrink-0 capitalize">
            {formatStatus(result.status)}
          </Badge>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {/* Mobile Search Trigger */}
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

  // Desktop presentation
  return (
    <div className={`relative w-full max-w-lg ${className}`}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
        <Input
          ref={searchRef}
          type="text"
          placeholder="Search goals, todos, issues..."
          value={query}
          onChange={handleInputChange}
          onFocus={handleFocus}
          className="pl-10 pr-4 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-border/50 focus:border-primary/50"
          data-testid="input-super-search"
        />
      </div>

      {isOpen && (query.trim().length >= 2 || results.length > 0) && (
        <Card 
          ref={resultsRef}
          className="absolute top-full left-0 right-0 mt-1 max-h-80 overflow-y-auto z-50 bg-background border-border shadow-lg"
          data-testid="card-search-results"
        >
          {isLoading && (
            <div className="p-4 text-center text-muted-foreground">
              <Search className="w-6 h-6 mx-auto mb-2 animate-spin" />
              Searching...
            </div>
          )}

          {!isLoading && debouncedQuery.trim().length < 2 && (
            <div className="p-4 text-center text-muted-foreground">
              Type at least 2 characters to search...
            </div>
          )}

          {!isLoading && debouncedQuery.trim().length >= 2 && results.length === 0 && (
            <div className="p-4 text-center text-muted-foreground">
              No results found for "{debouncedQuery}"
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
                <div className="p-3 text-center text-xs text-muted-foreground border-t border-border">
                  Showing {results.length} of {(searchResults as any).totalCount} results
                </div>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}