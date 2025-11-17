import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DollarSign, TrendingUp, Target, Globe } from "lucide-react";

export function RegionalCalculator() {
  const [regionalDealsPerMonth, setRegionalDealsPerMonth] = useState<number>(300);

  // Fixed assumption
  const REGIONAL_EARNING_PER_DEAL = 100;

  // Calculations
  const monthlyIncome = regionalDealsPerMonth * REGIONAL_EARNING_PER_DEAL;
  const annualIncome = monthlyIncome * 12;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return Math.round(value).toLocaleString('en-US');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold mb-2">Regional Manager Calculator</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Regionals just scale the same idea to multiple offices. User only chooses total monthly deals across the region.
        </p>
        <p className="text-sm text-muted-foreground mb-6">
          We'll assume Regionals earn $100 per deal across all offices (so 300 deals/month = $360k/year).
        </p>

        {/* Input */}
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="regional-deals">Total Regional Deals per Month</Label>
          <Input
            id="regional-deals"
            type="number"
            value={regionalDealsPerMonth}
            onChange={(e) => setRegionalDealsPerMonth(Number(e.target.value) || 0)}
            min="0"
            step="1"
            data-testid="input-regional-deals"
          />
          <p className="text-xs text-muted-foreground">
            Sum of all offices
          </p>
        </div>
      </div>

      {/* Display cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
        <Card data-testid="card-regional-deals-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Regional Deals per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(regionalDealsPerMonth)}</div>
              <Target className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-regional-earning-per-deal">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Earnings per Deal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(REGIONAL_EARNING_PER_DEAL)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
            <p className="text-xs text-muted-foreground mt-2">(constant)</p>
          </CardContent>
        </Card>

        <Card data-testid="card-monthly-regional-income">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Monthly Regional Income
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                {formatCurrency(monthlyIncome)}
              </div>
              <TrendingUp className="h-8 w-8 text-green-600 dark:text-green-400 opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-regional-annual-projection">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Annual Projection
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                {formatCurrency(annualIncome)}
              </div>
              <TrendingUp className="h-8 w-8 text-blue-600 dark:text-blue-400 opacity-40" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Note */}
      <div className="text-sm text-muted-foreground bg-muted/30 p-4 rounded-lg">
        <p>
          Regional earnings are based on total net deals across multiple profitable offices.
        </p>
      </div>
    </div>
  );
}
