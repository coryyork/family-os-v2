import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { ScorecardLineItem } from "@shared/schema";
import { cn } from "@/lib/utils";

type MeasurableWithOwner = ScorecardLineItem & { 
  owner?: { id: string; name: string; email: string }; 
  teamName?: string;
};

interface MeasurablePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (item: ScorecardLineItem & { owner?: { id: string; name: string; email: string } }) => void;
  onMultiSelect?: (items: (ScorecardLineItem & { owner?: { id: string; name: string; email: string } })[]) => void;
  selectedIds?: string[];
  title?: string;
  multiSelect?: boolean;
  scorecardName?: string;
}

export function MeasurablePickerDialog({
  open,
  onOpenChange,
  onSelect,
  onMultiSelect,
  selectedIds = [],
  title = "All Measurables",
  multiSelect = false,
  scorecardName
}: MeasurablePickerDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterByOwner, setFilterByOwner] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const itemsPerPage = 25;

  const { data: allMeasurables = [], isLoading } = useQuery<MeasurableWithOwner[]>({
    queryKey: ['/api/company/formula-measurables'],
    enabled: open,
  });

  const uniqueOwners = useMemo(() => {
    const ownerMap = new Map<string, { id: string; name: string }>();
    allMeasurables.forEach(item => {
      if (item.owner) {
        ownerMap.set(item.owner.id, { id: item.owner.id, name: item.owner.name });
      }
    });
    return Array.from(ownerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allMeasurables]);

  const filteredMeasurables = useMemo(() => {
    return allMeasurables.filter(item => {
      const matchesSearch = 
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.owner?.name?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesOwner = filterByOwner === "all" || item.ownerId === filterByOwner;
      
      return matchesSearch && matchesOwner;
    });
  }, [allMeasurables, searchQuery, filterByOwner]);

  const totalPages = Math.ceil(filteredMeasurables.length / itemsPerPage);
  const paginatedMeasurables = filteredMeasurables.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSingleSelect = (item: MeasurableWithOwner) => {
    onSelect(item);
    onOpenChange(false);
    setSearchQuery("");
    setCurrentPage(1);
  };

  const handleMultiSelectToggle = (item: MeasurableWithOwner) => {
    setInternalSelectedIds(prev => {
      if (prev.includes(item.id)) {
        return prev.filter(id => id !== item.id);
      } else {
        return [...prev, item.id];
      }
    });
  };

  const handleAddSelected = () => {
    if (onMultiSelect) {
      const selectedItems = allMeasurables.filter(item => internalSelectedIds.includes(item.id));
      onMultiSelect(selectedItems);
    }
    onOpenChange(false);
    setSearchQuery("");
    setCurrentPage(1);
    setInternalSelectedIds([]);
  };

  const handleClose = () => {
    onOpenChange(false);
    setSearchQuery("");
    setCurrentPage(1);
    setInternalSelectedIds([]);
    setFilterByOwner("all");
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map(n => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2);
  };

  const effectiveSelectedIds = multiSelect ? internalSelectedIds : selectedIds;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {scorecardName 
              ? `All the Measurables in your company` 
              : "All the Measurables in your company"}
          </p>
        </DialogHeader>

        <div className="flex items-center gap-4 py-4">
          <Select value={filterByOwner} onValueChange={setFilterByOwner}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Person: All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Person: All</SelectItem>
              {uniqueOwners.map(owner => (
                <SelectItem key={owner.id} value={owner.id}>{owner.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search measurables..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex-1 overflow-hidden border rounded-lg">
          <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-muted text-sm font-medium">
            <div className="col-span-1"></div>
            <div className="col-span-2">Owner</div>
            <div className="col-span-4">Title</div>
            <div className="col-span-2">Teams</div>
            <div className="col-span-2">Goal</div>
            <div className="col-span-1">Period</div>
          </div>

          <div className="overflow-y-auto max-h-[400px]">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : paginatedMeasurables.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <p>No measurables found</p>
                {searchQuery && <p className="text-sm">Try adjusting your search</p>}
              </div>
            ) : (
              paginatedMeasurables.map((item) => {
                const isSelected = effectiveSelectedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "grid grid-cols-12 gap-4 px-4 py-3 items-center border-b cursor-pointer transition-colors",
                      isSelected ? "bg-orange-50 dark:bg-orange-900/20" : "hover:bg-muted/50"
                    )}
                    onClick={() => multiSelect ? handleMultiSelectToggle(item) : handleSingleSelect(item)}
                  >
                    <div className="col-span-1">
                      <div className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center",
                        isSelected ? "border-orange-500 bg-orange-500" : "border-gray-300"
                      )}>
                        {isSelected && <div className="w-2 h-2 bg-white rounded-full" />}
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={item.owner?.email ? `https://api.dicebear.com/7.x/initials/svg?seed=${item.owner.name}` : undefined} />
                        <AvatarFallback className="text-xs bg-orange-100 text-orange-700">
                          {item.owner?.name ? getInitials(item.owner.name) : "?"}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                    <div className="col-span-4">
                      <span className="font-medium text-sm">{item.title}</span>
                    </div>
                    <div className="col-span-2">
                      {item.teamName ? (
                        <Badge variant="secondary" className="text-xs">{item.teamName}</Badge>
                      ) : (
                        <span className="text-sm text-muted-foreground">No team(s)</span>
                      )}
                    </div>
                    <div className="col-span-2">
                      <span className="text-sm">
                        {item.orientationRule === "greater_than_or_equal" ? ">=" : 
                         item.orientationRule === "less_than_or_equal" ? "<=" : "="} {item.goalValue ?? 0}
                      </span>
                    </div>
                    <div className="col-span-1">
                      <Badge 
                        variant="outline" 
                        className={cn(
                          "text-xs capitalize",
                          item.periodInterval === "daily" ? "border-blue-300 text-blue-700 dark:text-blue-300" : "border-green-300 text-green-700 dark:text-green-300"
                        )}
                      >
                        {item.periodInterval}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Items per page:</span>
            <span className="text-sm font-medium">{itemsPerPage}</span>
          </div>
          
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              {filteredMeasurables.length > 0 
                ? `${(currentPage - 1) * itemsPerPage + 1} – ${Math.min(currentPage * itemsPerPage, filteredMeasurables.length)} of ${filteredMeasurables.length}`
                : "0 items"
              }
            </span>
            
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            {multiSelect ? (
              <Button 
                onClick={handleAddSelected}
                disabled={internalSelectedIds.length === 0}
              >
                Add {internalSelectedIds.length > 0 ? internalSelectedIds.length : ''} Measurable{internalSelectedIds.length !== 1 ? 's' : ''}
              </Button>
            ) : (
              <Button disabled className="opacity-50">
                Add
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
