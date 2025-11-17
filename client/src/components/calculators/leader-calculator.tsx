import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DollarSign, TrendingUp, Calendar, Target, Users } from "lucide-react";

export function LeaderCalculator() {
  const [numAssociates, setNumAssociates] = useState<number>(5);

  // Fixed assumptions
  const SETS_PER_MONTH = 25;
  const PAY_PER_SET = 40;
  const CLOSE_RATE = 0.075;
  const PAY_PER_DEAL = 1000;
  const OVERRIDE_PER_SET = 5;
  const OVERRIDE_PER_DEAL = 100;

  // Calculations
  const teamSetsPerMonth = numAssociates * SETS_PER_MONTH;
  const teamDealsPerMonth = teamSetsPerMonth * CLOSE_RATE;
  const overrideFromSets = teamSetsPerMonth * OVERRIDE_PER_SET;
  const overrideFromDeals = teamDealsPerMonth * OVERRIDE_PER_DEAL;
  const monthlyIncome = overrideFromSets + overrideFromDeals;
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
        <h2 className="text-2xl font-bold mb-2">Leader Calculator</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Leaders make money by building a Setter team. User only chooses how many Setters they're leading. Everything else is assumed.
        </p>

        {/* Input */}
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="num-associates">Number of Sales Associates on Your Team</Label>
          <Input
            id="num-associates"
            type="number"
            value={numAssociates}
            onChange={(e) => setNumAssociates(Number(e.target.value) || 0)}
            min="0"
            step="1"
            data-testid="input-num-associates"
          />
          <p className="text-xs text-muted-foreground">
            Setters directly or indirectly under this Leader
          </p>
        </div>
      </div>

      {/* Display cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card data-testid="card-team-sets-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Team Sets per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(teamSetsPerMonth)}</div>
              <Calendar className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-team-new-clients-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Team New Clients per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(teamDealsPerMonth)}</div>
              <Target className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-override-from-sets">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Override from Sets (Leader)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(overrideFromSets)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-override-from-deals">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Override from Deals (Leader)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(overrideFromDeals)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-total-monthly-leader-income">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Monthly Leader Income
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

        <Card data-testid="card-leader-annual-projection">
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
          Assumes every Setter hits 25 sets/month at the standard Webware pace ($40/set, 7.5% close, $1,000 per deal, $5 + $100 override for Leaders).
        </p>
      </div>
    </div>
  );
}
