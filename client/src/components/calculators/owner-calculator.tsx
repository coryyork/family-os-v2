import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DollarSign, TrendingUp, Target, Building } from "lucide-react";

export function OwnerCalculator() {
  const [officeDealsPerMonth, setOfficeDealsPerMonth] = useState<number>(150);

  // Fixed assumption
  const OWNER_EARNING_PER_DEAL = 150;

  // Calculations
  const monthlyIncome = officeDealsPerMonth * OWNER_EARNING_PER_DEAL;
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
        <h2 className="text-2xl font-bold mb-2">Owner Calculator</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Owner's money is tied to office deals per month. User only picks that; we bake in a per-deal earning that matches your roadmap pay.
        </p>
        <p className="text-sm text-muted-foreground mb-6">
          We'll assume Owners effectively earn $150 per deal (this gives ~250–300k/year at 150–170 deals/month, which lines up with your ranges).
        </p>

        {/* Input */}
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="office-deals">Office Deals per Month</Label>
          <Input
            id="office-deals"
            type="number"
            value={officeDealsPerMonth}
            onChange={(e) => setOfficeDealsPerMonth(Number(e.target.value) || 0)}
            min="0"
            step="1"
            data-testid="input-office-deals"
          />
          <p className="text-xs text-muted-foreground">
            All net new clients from the office
          </p>
        </div>
      </div>

      {/* Display cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
        <Card data-testid="card-office-deals-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Office Deals per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(officeDealsPerMonth)}</div>
              <Target className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-owner-earning-per-deal">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Owner Earnings per Deal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(OWNER_EARNING_PER_DEAL)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
            <p className="text-xs text-muted-foreground mt-2">(constant)</p>
          </CardContent>
        </Card>

        <Card data-testid="card-monthly-owner-income">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Monthly Owner Income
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

        <Card data-testid="card-owner-annual-projection">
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
          Calibrated so 150+ net deals/month lands you in the $250k–$300k/year range from the roadmap.
        </p>
      </div>
    </div>
  );
}
