import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { TrendingUp, TrendingDown, Plus, Trash2, RefreshCw, DollarSign, AlertCircle, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserStock } from "@shared/schema";

interface StockQuote {
  symbol: string;
  currentPrice: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
  error?: string;
}

interface StockSearchResult {
  symbol: string;
  description: string;
  type: string;
}

export default function StockTrackingWidget() {
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStock, setSelectedStock] = useState<StockSearchResult | null>(null);
  const [newQuantity, setNewQuantity] = useState("");
  const [newPurchasePrice, setNewPurchasePrice] = useState("");
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stocks = [], isLoading: stocksLoading } = useQuery<UserStock[]>({
    queryKey: ["/api/user/stocks"],
  });

  const symbols = stocks.map(s => s.symbol);

  const { data: quotes = [], isLoading: quotesLoading, refetch: refetchQuotes } = useQuery<StockQuote[]>({
    queryKey: ["/api/stocks/quotes", symbols],
    queryFn: async () => {
      if (symbols.length === 0) return [];
      const res = await apiRequest("POST", "/api/stocks/quotes", { symbols });
      return res.json();
    },
    enabled: symbols.length > 0,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: searchResults = [], isLoading: searchLoading } = useQuery<StockSearchResult[]>({
    queryKey: ["/api/stocks/search", searchQuery],
    queryFn: async () => {
      if (searchQuery.length < 1) return [];
      const res = await fetch(`/api/stocks/search?q=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: searchQuery.length >= 1 && !selectedStock,
    staleTime: 10000,
  });

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSearchResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const addStockMutation = useMutation({
    mutationFn: async (data: { symbol: string; quantity: number; purchasePrice?: number }) => {
      const res = await apiRequest("POST", "/api/user/stocks", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/stocks"] });
      setShowAddForm(false);
      setSearchQuery("");
      setSelectedStock(null);
      setNewQuantity("");
      setNewPurchasePrice("");
      toast({ title: "Stock added successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to add stock", 
        description: error.message,
        variant: "destructive" 
      });
    },
  });

  const deleteStockMutation = useMutation({
    mutationFn: async (stockId: string) => {
      await apiRequest("DELETE", `/api/user/stocks/${stockId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/stocks"] });
      toast({ title: "Stock removed" });
    },
    onError: () => {
      toast({ 
        title: "Failed to remove stock", 
        variant: "destructive" 
      });
    },
  });

  const handleSelectStock = (stock: StockSearchResult) => {
    setSelectedStock(stock);
    setSearchQuery(stock.symbol);
    setShowSearchResults(false);
  };

  const handleClearSelection = () => {
    setSelectedStock(null);
    setSearchQuery("");
  };

  const handleAddStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStock || !newQuantity.trim()) return;

    const quantity = parseFloat(newQuantity);
    if (isNaN(quantity) || quantity <= 0) {
      toast({ title: "Invalid quantity", variant: "destructive" });
      return;
    }

    const purchasePrice = newPurchasePrice ? parseFloat(newPurchasePrice) : undefined;
    
    addStockMutation.mutate({
      symbol: selectedStock.symbol.toUpperCase(),
      quantity,
      purchasePrice: purchasePrice && !isNaN(purchasePrice) ? purchasePrice : undefined,
    });
  };

  const getQuote = (symbol: string): StockQuote | undefined => {
    return quotes.find(q => q.symbol === symbol);
  };

  const calculateTotalValue = () => {
    return stocks.reduce((total, stock) => {
      const quote = getQuote(stock.symbol);
      if (quote?.currentPrice) {
        return total + (quote.currentPrice * stock.quantity);
      }
      return total;
    }, 0);
  };

  const calculateTotalGainLoss = () => {
    return stocks.reduce((total, stock) => {
      const quote = getQuote(stock.symbol);
      if (quote?.currentPrice && stock.purchasePrice) {
        return total + ((quote.currentPrice - stock.purchasePrice) * stock.quantity);
      }
      return total;
    }, 0);
  };

  const apiError = quotes.find(q => q.error)?.error;

  if (stocksLoading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            My Stocks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            My Stocks
          </CardTitle>
          <div className="flex items-center gap-2">
            {stocks.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => refetchQuotes()}
                disabled={quotesLoading}
              >
                <RefreshCw className={cn("h-4 w-4", quotesLoading && "animate-spin")} />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setShowAddForm(!showAddForm)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {apiError && apiError.includes("not configured") && (
          <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-sm">
              <AlertCircle className="h-4 w-4" />
              <span>Add FINNHUB_API_KEY to enable live quotes</span>
            </div>
          </div>
        )}

        {showAddForm && (
          <form onSubmit={handleAddStock} className="mb-4 p-3 bg-muted/50 rounded-lg space-y-3">
            <div ref={searchRef} className="relative">
              {selectedStock ? (
                <div className="flex items-center justify-between p-2 bg-primary/10 rounded-lg border border-primary/20">
                  <div>
                    <span className="font-semibold text-sm">{selectedStock.symbol}</span>
                    <span className="text-xs text-muted-foreground ml-2">{selectedStock.description}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={handleClearSelection}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search stocks (e.g. Apple, AAPL)"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setShowSearchResults(true);
                      }}
                      onFocus={() => setShowSearchResults(true)}
                      className="text-sm pl-8"
                    />
                    {searchLoading && (
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                        <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  {showSearchResults && searchResults.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {searchResults.map((result) => (
                        <button
                          key={result.symbol}
                          type="button"
                          className="w-full px-3 py-2 text-left hover:bg-muted/50 flex items-center justify-between transition-colors"
                          onClick={() => handleSelectStock(result)}
                        >
                          <div className="flex-1 min-w-0">
                            <span className="font-semibold text-sm">{result.symbol}</span>
                            <span className="text-xs text-muted-foreground ml-2 truncate">
                              {result.description}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground ml-2 shrink-0">
                            {result.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {showSearchResults && searchQuery.length >= 1 && !searchLoading && searchResults.length === 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-lg p-3 text-center text-sm text-muted-foreground">
                      No stocks found
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Quantity"
                type="number"
                value={newQuantity}
                onChange={(e) => setNewQuantity(e.target.value)}
                className="text-sm"
                min="0"
                step="any"
              />
              <Input
                placeholder="Cost per share (optional)"
                type="number"
                value={newPurchasePrice}
                onChange={(e) => setNewPurchasePrice(e.target.value)}
                className="text-sm"
                min="0"
                step="any"
              />
            </div>
            <div className="flex gap-2">
              <Button 
                type="submit" 
                size="sm" 
                disabled={addStockMutation.isPending || !selectedStock || !newQuantity}
              >
                Add Stock
              </Button>
              <Button 
                type="button" 
                variant="ghost" 
                size="sm"
                onClick={() => {
                  setShowAddForm(false);
                  setSearchQuery("");
                  setSelectedStock(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {stocks.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground">
            <DollarSign className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No stocks tracked yet</p>
            <p className="text-xs">Click + to add your first stock</p>
          </div>
        ) : (
          <>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {stocks.map((stock) => {
                const quote = getQuote(stock.symbol);
                const isPositive = quote?.change ? quote.change >= 0 : true;
                const gainLoss = stock.purchasePrice && quote?.currentPrice 
                  ? (quote.currentPrice - stock.purchasePrice) * stock.quantity 
                  : null;

                return (
                  <div
                    key={stock.id}
                    className="flex items-center justify-between p-2 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{stock.symbol}</span>
                        <span className="text-xs text-muted-foreground">
                          {stock.quantity} shares
                        </span>
                      </div>
                      {quote?.currentPrice ? (
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-sm font-medium">
                            ${quote.currentPrice.toFixed(2)}
                          </span>
                          <span className={cn(
                            "text-xs flex items-center gap-0.5",
                            isPositive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                          )}>
                            {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                            {quote.changePercent?.toFixed(2)}%
                          </span>
                        </div>
                      ) : quotesLoading ? (
                        <Skeleton className="h-4 w-20 mt-1" />
                      ) : (
                        <span className="text-xs text-muted-foreground">No data</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {quote?.currentPrice && (
                        <div className="text-right">
                          <div className="text-sm font-medium">
                            ${(quote.currentPrice * stock.quantity).toFixed(2)}
                          </div>
                          {gainLoss !== null && (
                            <div className={cn(
                              "text-xs",
                              gainLoss >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                            )}>
                              {gainLoss >= 0 ? '+' : ''}{gainLoss.toFixed(2)}
                            </div>
                          )}
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteStockMutation.mutate(stock.id)}
                        disabled={deleteStockMutation.isPending}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {quotes.length > 0 && !apiError && (
              <div className="mt-4 pt-3 border-t">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Portfolio Value</span>
                  <span className="font-semibold">${calculateTotalValue().toFixed(2)}</span>
                </div>
                {stocks.some(s => s.purchasePrice) && (
                  <div className="flex justify-between items-center mt-1">
                    <span className="text-sm text-muted-foreground">Total Gain/Loss</span>
                    <span className={cn(
                      "font-semibold",
                      calculateTotalGainLoss() >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                    )}>
                      {calculateTotalGainLoss() >= 0 ? '+' : ''}${calculateTotalGainLoss().toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
