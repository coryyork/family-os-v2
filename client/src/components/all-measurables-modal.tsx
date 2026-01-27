import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { ScorecardLineItem } from "@shared/schema";

interface AllMeasurablesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (lineItemIds: string[]) => void;
  isAdding?: boolean;
  excludeIds?: string[];
  periodFilter?: string;
}

type LineItemWithOwner = ScorecardLineItem & {
  teamName?: string;
  owner?: {
    id: string;
    name?: string;
    email?: string;
  };
};

const ITEMS_PER_PAGE = 25;

const getInitials = (owner?: { name?: string; email?: string }) => {
  if (!owner) return "??";
  if (owner.name) {
    const parts = owner.name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return owner.name.substring(0, 2).toUpperCase();
  }
  if (owner.email) {
    return owner.email.substring(0, 2).toUpperCase();
  }
  return "??";
};

const getAvatarColor = (id?: string): string => {
  if (!id) return "bg-gray-400";
  const colors = [
    "bg-red-500",
    "bg-green-500",
    "bg-blue-500",
    "bg-yellow-500",
    "bg-purple-500",
    "bg-pink-500",
    "bg-indigo-500",
    "bg-teal-500",
    "bg-orange-500",
    "bg-cyan-500",
  ];
  const hash = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
};

const formatGoal = (item: ScorecardLineItem): string => {
  if (!item.goalValue) return "-";
  const prefix = item.orientationRule === "greater_than_or_equal" ? ">= " : "<= ";
  return `${prefix}${item.goalValue}`;
};

const formatPeriod = (period?: string): string => {
  if (!period) return "-";
  return period.charAt(0).toUpperCase() + period.slice(1).toLowerCase();
};

export function AllMeasurablesModal({
  open,
  onOpenChange,
  onAdd,
  isAdding = false,
  excludeIds = [],
  periodFilter,
}: AllMeasurablesModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);

  const { data: lineItems = [], isLoading } = useQuery<LineItemWithOwner[]>({
    queryKey: ['/api/company/accessible-scorecard-line-items'],
    enabled: open,
  });

  const uniqueOwners = useMemo(() => {
    const ownerMap = new Map<string, { id: string; name: string }>();
    lineItems.forEach((item) => {
      if (item.owner?.id) {
        const name = item.owner.name || item.owner.email || "Unknown";
        ownerMap.set(item.owner.id, { id: item.owner.id, name });
      } else if (item.ownerId) {
        if (!ownerMap.has(item.ownerId)) {
          ownerMap.set(item.ownerId, { id: item.ownerId, name: "Unknown Owner" });
        }
      }
    });
    return Array.from(ownerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [lineItems]);

  const filteredItems = useMemo(() => {
    return lineItems.filter((item) => {
      if (excludeIds.includes(item.id)) return false;
      if (periodFilter && item.periodInterval !== periodFilter) return false;
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const titleMatch = item.title?.toLowerCase().includes(query);
        const descMatch = item.description?.toLowerCase().includes(query);
        if (!titleMatch && !descMatch) return false;
      }
      if (personFilter !== "all" && item.ownerId !== personFilter) return false;
      return true;
    });
  }, [lineItems, excludeIds, periodFilter, searchQuery, personFilter]);

  const totalPages = Math.ceil(filteredItems.length / ITEMS_PER_PAGE);
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handleRowClick = (itemId: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(itemId)) {
      newSelected.delete(itemId);
    } else {
      newSelected.add(itemId);
    }
    setSelectedIds(newSelected);
  };

  const handleAdd = () => {
    onAdd(Array.from(selectedIds));
    setSelectedIds(new Set());
    setSearchQuery("");
    setPersonFilter("all");
    setCurrentPage(1);
  };

  const handleClose = () => {
    setSelectedIds(new Set());
    setSearchQuery("");
    setPersonFilter("all");
    setCurrentPage(1);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="text-xl font-semibold">Select Existing Measurables (TABLE VIEW)</DialogTitle>
          <DialogDescription>Choose from the table below - this is the NEW table format modal</DialogDescription>
        </DialogHeader>

        <div className="px-6 pb-4 flex gap-3">
          <Select value={personFilter} onValueChange={(value) => {
            setPersonFilter(value);
            setCurrentPage(1);
          }}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Person: All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Person: All</SelectItem>
              {uniqueOwners.map((owner) => (
                <SelectItem key={owner.id} value={owner.id}>
                  {owner.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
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

        <div className="flex-1 overflow-auto px-6">
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-12"></TableHead>
                  <TableHead className="w-[100px]">Owner</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead className="w-[140px]">Teams</TableHead>
                  <TableHead className="w-[100px]">Goal</TableHead>
                  <TableHead className="w-[100px]">Period</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Loading measurables...
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {searchQuery || personFilter !== "all"
                        ? "No measurables found matching your filters"
                        : "No measurables available"}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <TableRow
                        key={item.id}
                        className={`cursor-pointer hover:bg-muted/50 ${isSelected ? "bg-primary/5" : ""}`}
                        onClick={() => handleRowClick(item.id)}
                      >
                        <TableCell className="text-center">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mx-auto ${
                              isSelected
                                ? "border-primary bg-primary"
                                : "border-muted-foreground/40"
                            }`}
                          >
                            {isSelected && (
                              <div className="w-2 h-2 rounded-full bg-white" />
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-medium text-sm ${getAvatarColor(item.ownerId)}`}
                          >
                            {getInitials(item.owner)}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{item.title}</TableCell>
                        <TableCell>
                          {item.teamName ? (
                            <Badge variant="secondary" className="font-normal">
                              {item.teamName}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-sm">No team(s)</span>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {formatGoal(item)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-normal bg-green-50 text-green-700 border-green-200">
                            {formatPeriod(item.periodInterval)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="px-6 py-4 border-t flex items-center justify-between">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span>Items per page: {ITEMS_PER_PAGE}</span>
            <span>
              {filteredItems.length > 0
                ? `${(currentPage - 1) * ITEMS_PER_PAGE + 1} – ${Math.min(currentPage * ITEMS_PER_PAGE, filteredItems.length)} of ${filteredItems.length}`
                : "0 of 0"}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              onClick={handleAdd}
              disabled={selectedIds.size === 0 || isAdding}
              className="bg-gray-700 hover:bg-gray-800 text-white"
            >
              {isAdding ? "Adding..." : "Add"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
