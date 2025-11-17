import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrainerCalculator } from "@/components/calculators/trainer-calculator";
import { LeaderCalculator } from "@/components/calculators/leader-calculator";
import { OwnerCalculator } from "@/components/calculators/owner-calculator";
import { RegionalCalculator } from "@/components/calculators/regional-calculator";
import { Calculator } from "lucide-react";

export default function CalculatorsPage() {
  return (
    <div className="container mx-auto py-6 px-4 max-w-7xl">
      <div className="flex items-center gap-3 mb-6">
        <Calculator className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Income Calculators</h1>
          <p className="text-muted-foreground">
            Calculate potential income for each role in your sales organization
          </p>
        </div>
      </div>

      <Tabs defaultValue="trainer" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 lg:grid-cols-4">
          <TabsTrigger value="trainer" data-testid="tab-trainer">
            Trainer
          </TabsTrigger>
          <TabsTrigger value="leader" data-testid="tab-leader">
            Leader
          </TabsTrigger>
          <TabsTrigger value="owner" data-testid="tab-owner">
            Owner
          </TabsTrigger>
          <TabsTrigger value="regional" data-testid="tab-regional">
            Regional Manager
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trainer" data-testid="content-trainer">
          <TrainerCalculator />
        </TabsContent>

        <TabsContent value="leader" data-testid="content-leader">
          <LeaderCalculator />
        </TabsContent>

        <TabsContent value="owner" data-testid="content-owner">
          <OwnerCalculator />
        </TabsContent>

        <TabsContent value="regional" data-testid="content-regional">
          <RegionalCalculator />
        </TabsContent>
      </Tabs>
    </div>
  );
}
