import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DollarSign, TrendingUp, Calendar, Target } from "lucide-react";

export function TrainerCalculator() {
  const [setsPerDay, setSetsPerDay] = useState<number>(3);

  // Fixed assumptions
  const PAY_PER_SET = 40;
  const CLOSE_RATE = 0.075;
  const PAY_PER_DEAL = 1000;
  const WORK_DAYS_PER_MONTH = 30;

  // Calculations
  const monthlySets = setsPerDay * WORK_DAYS_PER_MONTH;
  const monthlyDeals = monthlySets * CLOSE_RATE;
  const setsIncome = monthlySets * PAY_PER_SET;
  const dealsIncome = monthlyDeals * PAY_PER_DEAL;
  const monthlyIncome = setsIncome + dealsIncome;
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
        <h2 className="text-2xl font-bold mb-2">Trainer Calculator</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Trainers are just higher-output closers using the same engine. Keep it simple.
        </p>

        {/* Input */}
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="sets-per-day">Sets per Day</Label>
          <Input
            id="sets-per-day"
            type="number"
            value={setsPerDay}
            onChange={(e) => setSetsPerDay(Number(e.target.value) || 0)}
            min="0"
            step="0.1"
            data-testid="input-sets-per-day"
          />
          <p className="text-xs text-muted-foreground">
            How many sets/demos the Trainer personally generates
          </p>
        </div>
      </div>

      {/* Display cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card data-testid="card-sets-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sets per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(monthlySets)}</div>
              <Calendar className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-new-clients-per-month">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              New Clients per Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatNumber(monthlyDeals)}</div>
              <Target className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-income-from-sets">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Income from Sets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(setsIncome)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-income-from-deals">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Income from Deals
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{formatCurrency(dealsIncome)}</div>
              <DollarSign className="h-8 w-8 text-muted-foreground opacity-40" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-total-monthly-income">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Monthly Income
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

        <Card data-testid="card-annual-projection">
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
          Trainer pay ranges in the roadmap (5k–25k+/month) are based on maintaining 3–5+ sets/day and helping your Setters ramp up.
        </p>
      </div>
    </div>
  );
}
