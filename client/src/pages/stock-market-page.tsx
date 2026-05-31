import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { apiRequest } from "@/lib/queryClient";
import { SEOHead } from "@/components/seo-head";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, TrendingUp, TrendingDown, Search, DollarSign, Wallet, BarChart3, Trophy, ArrowUpRight, ArrowDownRight, RefreshCw } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";

interface StockHolding {
  id: string;
  symbol: string;
  companyName: string | null;
  quantity: number;
  averageCost: number;
  currentPrice: number | null;
}

interface StockTransaction {
  id: string;
  symbol: string;
  companyName: string | null;
  transactionType: 'buy' | 'sell';
  quantity: number;
  pricePerShare: number;
  totalAmount: number;
  createdAt: string;
}

interface Portfolio {
  id: string;
  cashBalance: number;
  totalValue: number;
  holdings: StockHolding[];
  recentTransactions: StockTransaction[];
}

interface LeaderboardEntry {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string | null;
  cashBalance: number;
  totalValue: number;
  updatedAt: string;
}

interface StockQuote {
  c: number;  // Current price
  h: number;  // High
  l: number;  // Low
  o: number;  // Open
  pc: number; // Previous close
  d: number;  // Change
  dp: number; // Percent change
  profile: {
    name?: string;
    logo?: string;
    ticker?: string;
  };
}

export default function StockMarketPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedTeamId, teams, handleTeamChange } = useTeam();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [tradeDialog, setTradeDialog] = useState<{ type: 'buy' | 'sell'; symbol: string; companyName: string; price: number } | null>(null);
  const [tradeQuantity, setTradeQuantity] = useState("");

  const { data: portfolio, isLoading: portfolioLoading, refetch: refetchPortfolio } = useQuery<Portfolio>({
    queryKey: ["/api/stock-market/portfolio"],
  });

  const { data: leaderboard, isLoading: leaderboardLoading } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/stock-market/leaderboard"],
  });

  const { data: searchResults, isLoading: searchLoading } = useQuery<{ results: any[] }>({
    queryKey: ["/api/stock-market/search", debouncedSearch],
    queryFn: async () => {
      const res = await fetch(`/api/stock-market/search?q=${encodeURIComponent(debouncedSearch)}`, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    enabled: debouncedSearch.length >= 2,
    staleTime: 60000,
  });

  const { data: stockQuote, isLoading: quoteLoading, refetch: refetchQuote } = useQuery<StockQuote>({
    queryKey: ["/api/stock-market/quote", selectedSymbol],
    queryFn: async () => {
      const res = await fetch(`/api/stock-market/quote/${selectedSymbol}`, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Quote fetch failed");
      return res.json();
    },
    enabled: !!selectedSymbol,
    refetchInterval: 30000,
  });

  // Fetch live prices for all holdings
  const holdingSymbols = portfolio?.holdings?.map(h => h.symbol) || [];
  const { data: liveQuotes, isLoading: liveQuotesLoading, refetch: refetchLiveQuotes } = useQuery<{ quotes: Record<string, { c: number; d: number; dp: number }> }>({
    queryKey: ["/api/stock-market/batch-quotes", holdingSymbols.join(",")],
    queryFn: async () => {
      const res = await apiRequest("POST", "/api/stock-market/batch-quotes", { symbols: holdingSymbols });
      if (!res.ok) throw new Error("Batch quote fetch failed");
      return res.json();
    },
    enabled: holdingSymbols.length > 0,
    refetchInterval: 60000, // Refresh every minute
    staleTime: 30000,
  });

  const getUserHolding = (symbol: string) => {
    return portfolio?.holdings?.find(h => h.symbol === symbol);
  };

  // Get live price for a symbol from batch quotes
  const getLivePrice = (symbol: string): number | null => {
    const upperSymbol = symbol.toUpperCase();
    return liveQuotes?.quotes?.[upperSymbol]?.c ?? null;
  };

  const canSell = tradeDialog?.type === 'sell' ? 
    (getUserHolding(tradeDialog.symbol)?.quantity || 0) > 0 : true;

  const buyMutation = useMutation({
    mutationFn: async (data: { symbol: string; quantity: number; pricePerShare: number; companyName: string }) => {
      const res = await apiRequest("POST", "/api/stock-market/buy", data);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Success", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/stock-market/portfolio"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stock-market/leaderboard"] });
      setTradeDialog(null);
      setTradeQuantity("");
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to buy stock", variant: "destructive" });
    },
  });

  const sellMutation = useMutation({
    mutationFn: async (data: { symbol: string; quantity: number; pricePerShare: number; companyName: string }) => {
      const res = await apiRequest("POST", "/api/stock-market/sell", data);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Success", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/stock-market/portfolio"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stock-market/leaderboard"] });
      setTradeDialog(null);
      setTradeQuantity("");
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to sell stock", variant: "destructive" });
    },
  });

  // Mutation to update portfolio value in database for leaderboard (sends live prices for server-side computation)
  const updatePortfolioValueMutation = useMutation({
    mutationFn: async (prices: Record<string, number>) => {
      const res = await apiRequest("PATCH", "/api/stock-market/portfolio/update-value", { prices });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/stock-market/leaderboard"] });
    },
  });

  const handleTrade = () => {
    if (!tradeDialog || !tradeQuantity) return;
    const quantity = parseInt(tradeQuantity);
    if (isNaN(quantity) || quantity <= 0) {
      toast({ title: "Error", description: "Please enter a valid quantity", variant: "destructive" });
      return;
    }

    const tradeData = {
      symbol: tradeDialog.symbol,
      quantity,
      pricePerShare: tradeDialog.price,
      companyName: tradeDialog.companyName,
    };

    if (tradeDialog.type === 'buy') {
      buyMutation.mutate(tradeData);
    } else {
      sellMutation.mutate(tradeData);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

  const formatPercent = (value: number) => {
    return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
  };

  const getGainLoss = (holding: StockHolding) => {
    // Prefer live price, fallback to stored currentPrice, then averageCost
    const livePrice = getLivePrice(holding.symbol);
    const currentPrice = livePrice ?? holding.currentPrice ?? holding.averageCost;
    const totalCost = holding.averageCost * holding.quantity;
    const currentValue = currentPrice * holding.quantity;
    const gainLoss = currentValue - totalCost;
    const gainLossPercent = ((currentPrice - holding.averageCost) / holding.averageCost) * 100;
    return { gainLoss, gainLossPercent, currentValue, currentPrice };
  };

  const holdingsValue = portfolio?.holdings?.reduce((sum, h) => {
    const livePrice = getLivePrice(h.symbol);
    const price = livePrice ?? h.currentPrice ?? h.averageCost;
    return sum + price * h.quantity;
  }, 0) || 0;

  // Calculate real-time portfolio value from cash + live holdings value
  const portfolioValue = portfolio ? (portfolio.cashBalance + holdingsValue) : 25000;
  const totalGainLoss = portfolioValue - 25000;
  const totalGainLossPercent = ((totalGainLoss / 25000) * 100);

  // Update the portfolio value in database for accurate leaderboard
  useEffect(() => {
    if (portfolio && portfolio.holdings?.length > 0 && Math.abs(portfolioValue - portfolio.totalValue) > 0.01) {
      // Collect live prices to send to server
      const prices: Record<string, number> = {};
      for (const holding of portfolio.holdings) {
        const livePrice = getLivePrice(holding.symbol);
        if (livePrice && livePrice > 0) {
          prices[holding.symbol] = livePrice;
        }
      }
      // Only update if we have at least some live prices
      if (Object.keys(prices).length > 0) {
        updatePortfolioValueMutation.mutate(prices);
      }
    }
  }, [portfolioValue, portfolio?.totalValue, portfolio?.holdings]);

  const userRank = leaderboard?.findIndex(e => e.userId === user?.id) ?? -1;

  return (
    <>
      <SEOHead
        title="Stock Market Player - Family OS Games"
        description="Trade real stocks with virtual money. Start with $25,000 and compete with your team to build the biggest portfolio in this stock market simulation game."
        keywords="stock market game, virtual trading, stock simulation, team competition, investment game"
      />
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
          
          <main className="flex-1 overflow-y-auto p-4 md:p-6">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <BarChart3 className="h-8 w-8 text-primary" />
                  <div>
                    <h1 className="text-2xl md:text-3xl font-bold">Stock Market Player</h1>
                    <p className="text-muted-foreground">Trade stocks with virtual money and compete on the leaderboard</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => refetchPortfolio()}>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </Button>
              </div>

      {portfolioLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-4 mb-6">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Portfolio Value</CardDescription>
                <CardTitle className="text-2xl">{formatCurrency(portfolioValue)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`flex items-center text-sm ${totalGainLoss >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {totalGainLoss >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                  {formatCurrency(Math.abs(totalGainLoss))} ({formatPercent(totalGainLossPercent)})
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Cash Balance</CardDescription>
                <CardTitle className="text-2xl">{formatCurrency(portfolio?.cashBalance || 25000)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center text-sm text-muted-foreground">
                  <Wallet className="h-4 w-4 mr-1" />
                  Available to trade
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Holdings Value</CardDescription>
                <CardTitle className="text-2xl">{formatCurrency(holdingsValue)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center text-sm text-muted-foreground">
                  <DollarSign className="h-4 w-4 mr-1" />
                  {portfolio?.holdings?.length || 0} positions
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Leaderboard Rank</CardDescription>
                <CardTitle className="text-2xl">#{userRank >= 0 ? userRank + 1 : '-'}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center text-sm text-muted-foreground">
                  <Trophy className="h-4 w-4 mr-1" />
                  of {leaderboard?.length || 0} players
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="trade" className="space-y-4">
            <TabsList>
              <TabsTrigger value="trade">Trade</TabsTrigger>
              <TabsTrigger value="holdings">Holdings</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
              <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
            </TabsList>

            <TabsContent value="trade" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Search Stocks</CardTitle>
                    <CardDescription>Find stocks to buy or sell</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="relative">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search by symbol or company name..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    
                    {searchLoading && (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    )}
                    
                    {searchResults?.results?.length > 0 && (
                      <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
                        {searchResults.results.map((result: any) => (
                          <div
                            key={result.symbol}
                            className={`p-3 rounded-lg border cursor-pointer hover:bg-accent transition-colors ${
                              selectedSymbol === result.symbol ? 'bg-accent border-primary' : ''
                            }`}
                            onClick={() => setSelectedSymbol(result.symbol)}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="font-semibold">{result.symbol}</span>
                                <span className="text-muted-foreground ml-2 text-sm">{result.description}</span>
                              </div>
                              <Badge variant="secondary">{result.type}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Stock Details</CardTitle>
                    <CardDescription>
                      {selectedSymbol ? `${selectedSymbol} - Real-time quote` : 'Select a stock to view details'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {!selectedSymbol ? (
                      <div className="text-center py-8 text-muted-foreground">
                        Search and select a stock to see its details
                      </div>
                    ) : quoteLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin" />
                      </div>
                    ) : stockQuote ? (
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          {stockQuote.profile?.logo && (
                            <img src={stockQuote.profile.logo} alt="" className="h-10 w-10 rounded" />
                          )}
                          <div>
                            <h3 className="font-semibold text-lg">{stockQuote.profile?.name || selectedSymbol}</h3>
                            <span className="text-muted-foreground">{selectedSymbol}</span>
                          </div>
                        </div>
                        
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-bold">{formatCurrency(stockQuote.c)}</span>
                          <span className={`flex items-center ${stockQuote.d >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {stockQuote.d >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                            {formatCurrency(Math.abs(stockQuote.d))} ({formatPercent(stockQuote.dp)})
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-muted-foreground">Open:</span>
                            <span className="ml-2">{formatCurrency(stockQuote.o)}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Prev Close:</span>
                            <span className="ml-2">{formatCurrency(stockQuote.pc)}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">High:</span>
                            <span className="ml-2">{formatCurrency(stockQuote.h)}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Low:</span>
                            <span className="ml-2">{formatCurrency(stockQuote.l)}</span>
                          </div>
                        </div>
                        
                        <div className="flex gap-2">
                          <Button
                            className="flex-1"
                            onClick={() => setTradeDialog({
                              type: 'buy',
                              symbol: selectedSymbol,
                              companyName: stockQuote.profile?.name || selectedSymbol,
                              price: stockQuote.c
                            })}
                          >
                            <TrendingUp className="h-4 w-4 mr-2" />
                            Buy
                          </Button>
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => setTradeDialog({
                              type: 'sell',
                              symbol: selectedSymbol,
                              companyName: stockQuote.profile?.name || selectedSymbol,
                              price: stockQuote.c
                            })}
                          >
                            <TrendingDown className="h-4 w-4 mr-2" />
                            Sell
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        Unable to fetch stock data
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="holdings">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Your Holdings</CardTitle>
                    <CardDescription>Stocks you currently own</CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refetchLiveQuotes()}
                    disabled={liveQuotesLoading}
                  >
                    {liveQuotesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    <span className="ml-2">Refresh Prices</span>
                  </Button>
                </CardHeader>
                <CardContent>
                  {!portfolio?.holdings?.length ? (
                    <div className="text-center py-8 text-muted-foreground">
                      You don't own any stocks yet. Search and buy stocks to get started!
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {portfolio.holdings.map((holding) => {
                        const { gainLoss, gainLossPercent, currentValue, currentPrice } = getGainLoss(holding);
                        const hasLivePrice = getLivePrice(holding.symbol) !== null;
                        return (
                          <div key={holding.id} className="flex items-center justify-between p-4 border rounded-lg">
                            <div className="flex items-center gap-4">
                              <div>
                                <div className="font-semibold">{holding.symbol}</div>
                                <div className="text-sm text-muted-foreground">{holding.companyName || holding.symbol}</div>
                              </div>
                            </div>
                            <div className="text-center">
                              <div className="font-medium">{holding.quantity} shares</div>
                              <div className="text-sm text-muted-foreground">@ {formatCurrency(holding.averageCost)}</div>
                            </div>
                            <div className="text-center">
                              <div className="text-sm text-muted-foreground">Current Price</div>
                              <div className={`font-medium ${hasLivePrice ? '' : 'text-muted-foreground'}`}>
                                {formatCurrency(currentPrice)}
                                {!hasLivePrice && liveQuotesLoading && <Loader2 className="h-3 w-3 animate-spin inline ml-1" />}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold">{formatCurrency(currentValue)}</div>
                              <div className={`text-sm ${gainLoss >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {gainLoss >= 0 ? '+' : ''}{formatCurrency(gainLoss)} ({formatPercent(gainLossPercent)})
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedSymbol(holding.symbol);
                                refetchQuote();
                              }}
                            >
                              Trade
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="history">
              <Card>
                <CardHeader>
                  <CardTitle>Transaction History</CardTitle>
                  <CardDescription>Your recent buy and sell orders</CardDescription>
                </CardHeader>
                <CardContent>
                  {!portfolio?.recentTransactions?.length ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No transactions yet
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {portfolio.recentTransactions.map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center gap-3">
                            <Badge variant={tx.transactionType === 'buy' ? 'default' : 'secondary'}>
                              {tx.transactionType.toUpperCase()}
                            </Badge>
                            <div>
                              <span className="font-medium">{tx.symbol}</span>
                              <span className="text-muted-foreground ml-2 text-sm">{tx.companyName}</span>
                            </div>
                          </div>
                          <div className="text-center">
                            <div className="text-sm">{tx.quantity} shares @ {formatCurrency(tx.pricePerShare)}</div>
                          </div>
                          <div className="text-right">
                            <div className={tx.transactionType === 'buy' ? 'text-red-600' : 'text-green-600'}>
                              {tx.transactionType === 'buy' ? '-' : '+'}{formatCurrency(tx.totalAmount)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(tx.createdAt), { addSuffix: true })}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="leaderboard">
              <Card>
                <CardHeader>
                  <CardTitle>Leaderboard</CardTitle>
                  <CardDescription>See who's winning the stock market game</CardDescription>
                </CardHeader>
                <CardContent>
                  {leaderboardLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  ) : !leaderboard?.length ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No players yet. Be the first to trade!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {leaderboard.map((entry, index) => {
                        const isCurrentUser = entry.userId === user?.id;
                        // For current user, use live calculated portfolio value instead of stored value
                        const displayValue = isCurrentUser ? portfolioValue : entry.totalValue;
                        const gainLoss = displayValue - 25000;
                        const gainLossPercent = (gainLoss / 25000) * 100;
                        
                        return (
                          <div 
                            key={entry.id} 
                            className={`flex items-center justify-between p-4 border rounded-lg ${
                              isCurrentUser ? 'bg-primary/5 border-primary' : ''
                            }`}
                          >
                            <div className="flex items-center gap-4">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold ${
                                index === 0 ? 'bg-yellow-500 text-white' :
                                index === 1 ? 'bg-gray-400 text-white' :
                                index === 2 ? 'bg-amber-700 text-white' :
                                'bg-muted text-muted-foreground'
                              }`}>
                                {index + 1}
                              </div>
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={entry.userPhoto || undefined} />
                                <AvatarFallback>{entry.userName?.charAt(0) || '?'}</AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="font-medium">{entry.userName}</div>
                                {isCurrentUser && <Badge variant="secondary" className="text-xs">You</Badge>}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold">{formatCurrency(displayValue)}</div>
                              <div className={`text-sm ${gainLoss >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {gainLoss >= 0 ? '+' : ''}{formatCurrency(gainLoss)} ({formatPercent(gainLossPercent)})
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

      <Dialog open={!!tradeDialog} onOpenChange={(open) => !open && setTradeDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tradeDialog?.type === 'buy' ? 'Buy' : 'Sell'} {tradeDialog?.symbol}
            </DialogTitle>
            <DialogDescription>
              {tradeDialog?.companyName} at {tradeDialog && formatCurrency(tradeDialog.price)} per share
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Number of Shares</Label>
              <Input
                type="number"
                min="1"
                value={tradeQuantity}
                onChange={(e) => setTradeQuantity(e.target.value)}
                placeholder="Enter quantity"
              />
              {tradeDialog?.type === 'buy' && portfolio && (
                <p className="text-sm text-muted-foreground">
                  Max you can buy: <span className="font-medium text-foreground">{Math.floor(portfolio.cashBalance / tradeDialog.price)} shares</span> ({formatCurrency(portfolio.cashBalance)} available)
                </p>
              )}
              {tradeDialog?.type === 'sell' && (
                <p className="text-sm text-muted-foreground">
                  You own: <span className="font-medium text-foreground">{getUserHolding(tradeDialog.symbol)?.quantity || 0} shares</span>
                </p>
              )}
            </div>
            
            {tradeQuantity && tradeDialog && (
              <div className="p-3 bg-muted rounded-lg">
                <div className="flex justify-between text-sm">
                  <span>Price per share:</span>
                  <span>{formatCurrency(tradeDialog.price)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Quantity:</span>
                  <span>{tradeQuantity}</span>
                </div>
                <div className="flex justify-between font-semibold mt-2 pt-2 border-t">
                  <span>Total:</span>
                  <span>{formatCurrency(parseFloat(tradeQuantity) * tradeDialog.price)}</span>
                </div>
                {tradeDialog.type === 'buy' && portfolio && (
                  <div className="text-sm text-muted-foreground mt-2">
                    Available: {formatCurrency(portfolio.cashBalance)}
                  </div>
                )}
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setTradeDialog(null)}>
              Cancel
            </Button>
            <Button 
              onClick={handleTrade}
              disabled={buyMutation.isPending || sellMutation.isPending}
            >
              {(buyMutation.isPending || sellMutation.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {tradeDialog?.type === 'buy' ? 'Buy' : 'Sell'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
