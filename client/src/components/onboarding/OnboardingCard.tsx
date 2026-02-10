import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { 
  Target, Bot, Users, Network, Compass, Flag, GitBranch, BarChart3, Calendar, MessageSquare,
  CheckCircle2, ChevronRight, Sparkles, X
} from "lucide-react";
import { cn } from "@/lib/utils";

interface OnboardingStep {
  id: string;
  step: number;
  title: string;
  description: string;
  completed: boolean;
  route: string;
  icon: string;
}

interface OnboardingStatus {
  steps: OnboardingStep[];
  progress: {
    completed: number;
    total: number;
    percent: number;
  };
  isFullyCompleted: boolean;
  isCompanyAdmin: boolean;
}

const iconMap: Record<string, any> = {
  Target,
  Bot,
  Users,
  Network,
  Compass,
  Flag,
  GitBranch,
  BarChart3,
  Calendar,
  MessageSquare,
};

interface OnboardingCardProps {
  onOpenWizard?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function OnboardingCard({ onOpenWizard, onDismiss, className }: OnboardingCardProps) {
  const [, navigate] = useLocation();

  const { data: onboardingStatus, isLoading } = useQuery<OnboardingStatus>({
    queryKey: ["/api/onboarding/status"],
    staleTime: 30000,
  });

  if (isLoading) {
    return (
      <Card className={cn("", className)} data-testid="onboarding-card-loading">
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/2"></div>
            <div className="h-2 bg-muted rounded"></div>
            <div className="space-y-2">
              <div className="h-10 bg-muted rounded"></div>
              <div className="h-10 bg-muted rounded"></div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!onboardingStatus || onboardingStatus.isFullyCompleted) {
    return null;
  }

  const incompleteSteps = onboardingStatus.steps.filter(s => !s.completed);
  const nextSteps = incompleteSteps.slice(0, 3);

  const handleStepClick = (route: string) => {
    navigate(route);
  };

  return (
    <Card className={cn("relative overflow-hidden", className)} data-testid="onboarding-card">
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-2 top-2 h-8 w-8"
          onClick={onDismiss}
          data-testid="onboarding-card-dismiss"
        >
          <X className="h-4 w-4" />
        </Button>
      )}
      
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-5 w-5 text-primary" />
          Getting Started
        </CardTitle>
      </CardHeader>
      
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Setup Progress</span>
            <span className="font-medium text-primary">{onboardingStatus.progress.percent}%</span>
          </div>
          <Progress value={onboardingStatus.progress.percent} className="h-2" />
          <p className="text-xs text-muted-foreground">
            {onboardingStatus.progress.completed} of {onboardingStatus.progress.total} steps completed
          </p>
        </div>
        
        <div className="space-y-2">
          <p className="text-sm font-medium">Next steps</p>
          {nextSteps.map((step) => {
            const StepIcon = iconMap[step.icon];
            return (
              <button
                key={step.id}
                onClick={() => handleStepClick(step.route)}
                className="w-full flex items-center gap-3 p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors text-left"
                data-testid={`onboarding-card-step-${step.id}`}
              >
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {StepIcon && <StepIcon className="h-4 w-4 text-primary" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{step.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{step.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              </button>
            );
          })}
        </div>
        
        {incompleteSteps.length > 3 && onOpenWizard && (
          <Button 
            variant="outline" 
            className="w-full"
            onClick={onOpenWizard}
            data-testid="onboarding-card-view-all"
          >
            View all {incompleteSteps.length} remaining steps
          </Button>
        )}
        
        {onOpenWizard && incompleteSteps.length <= 3 && (
          <Button 
            variant="ghost" 
            className="w-full text-muted-foreground"
            onClick={onOpenWizard}
            data-testid="onboarding-card-open-wizard"
          >
            Open setup guide
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
