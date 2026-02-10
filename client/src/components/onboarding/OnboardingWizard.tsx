import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Target, Bot, Users, Network, Compass, Flag, GitBranch, BarChart3, Calendar, MessageSquare,
  CheckCircle2, Circle, ChevronRight, X, Sparkles, ArrowRight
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

const stepContent: Record<string, { tips: string[]; benefits: string }> = {
  "mission-vision-values": {
    tips: [
      "Start with your company's core purpose - why do you exist?",
      "Define where you want to be in 10 years",
      "List 3-5 core values that guide decisions"
    ],
    benefits: "A clear mission, vision, and values align your entire team around shared goals and decision-making principles."
  },
  "ai-assistant": {
    tips: [
      "Add documents that describe your processes",
      "Include FAQs and common procedures",
      "Upload onboarding materials and guidelines"
    ],
    benefits: "Your AI assistant becomes smarter with more context, helping team members find answers quickly."
  },
  "create-team": {
    tips: [
      "Create teams based on departments or projects",
      "Add all team members with their roles",
      "Assign a team leader for accountability"
    ],
    benefits: "Teams enable focused collaboration and ensure the right people are involved in the right discussions."
  },
  "accountability-chart": {
    tips: [
      "Start with key leadership positions",
      "Define clear roles and responsibilities",
      "Map reporting relationships"
    ],
    benefits: "An accountability chart clarifies who owns what, reducing confusion and improving decision-making speed."
  },
  "vision-plan": {
    tips: [
      "Think big for your 3-year picture",
      "Break it down into annual milestones",
      "Make goals specific and measurable"
    ],
    benefits: "Long-term vision keeps everyone focused on what matters most, while annual plans make progress trackable."
  },
  "add-goals": {
    tips: [
      "Set 3-7 quarterly goals per team",
      "Make each goal specific with measurable outcomes",
      "Assign a single owner for each goal"
    ],
    benefits: "Goals drive focus and accountability, ensuring teams prioritize work that moves the needle."
  },
  "process-map": {
    tips: [
      "Start with your core business process",
      "Document each stage clearly",
      "Assign process owners for accountability"
    ],
    benefits: "Process maps reduce confusion, improve consistency, and make it easier to identify bottlenecks."
  },
  "scorecard": {
    tips: [
      "Choose 5-15 key metrics per team",
      "Set realistic weekly targets",
      "Include leading and lagging indicators"
    ],
    benefits: "Scorecards keep teams focused on what matters and enable early detection of issues before they become problems."
  },
  "first-meeting": {
    tips: [
      "Schedule your first weekly meeting",
      "Follow the meeting agenda structure",
      "Keep it under 90 minutes"
    ],
    benefits: "Regular meetings create rhythm and accountability, ensuring issues are addressed and progress is tracked."
  },
  "sms-assistant": {
    tips: [
      "Add your phone number in Settings > Profile",
      "Save Zero's number: +1 (606) 708-8966",
      "Text Zero to create todos, check goals, and more"
    ],
    benefits: "SMS access lets you manage your work from anywhere — create tasks, check on goals, and get updates without opening the app."
  },
};

interface OnboardingWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss?: () => void;
}

export function OnboardingWizard({ open, onOpenChange, onDismiss }: OnboardingWizardProps) {
  const [, navigate] = useLocation();
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  const { data: onboardingStatus, isLoading } = useQuery<OnboardingStatus>({
    queryKey: ["/api/onboarding/status"],
    enabled: open,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (onboardingStatus?.steps && !selectedStepId) {
      const firstIncomplete = onboardingStatus.steps.find(s => !s.completed);
      if (firstIncomplete) {
        setSelectedStepId(firstIncomplete.id);
      } else if (onboardingStatus.steps.length > 0) {
        setSelectedStepId(onboardingStatus.steps[0].id);
      }
    }
  }, [onboardingStatus, selectedStepId]);

  const selectedStep = onboardingStatus?.steps.find(s => s.id === selectedStepId);
  const content = selectedStep ? stepContent[selectedStep.id] : null;
  const IconComponent = selectedStep ? iconMap[selectedStep.icon] : null;

  const handleStartStep = () => {
    if (selectedStep) {
      onOpenChange(false);
      navigate(selectedStep.route);
    }
  };

  const handleDismiss = () => {
    onDismiss?.();
    onOpenChange(false);
  };

  if (isLoading) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl h-[600px] p-0 overflow-hidden">
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!onboardingStatus) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[600px] p-0 overflow-hidden" data-testid="onboarding-wizard-dialog">
        <div className="flex h-full">
          <div className="w-80 bg-muted/30 border-r flex flex-col">
            <div className="p-6 border-b">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="h-5 w-5 text-primary" />
                <h2 className="font-semibold text-lg">Setup Guide</h2>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Progress</span>
                  <span className="font-medium">{onboardingStatus.progress.completed}/{onboardingStatus.progress.total}</span>
                </div>
                <Progress value={onboardingStatus.progress.percent} className="h-2" />
                <p className="text-xs text-muted-foreground">
                  {onboardingStatus.progress.percent}% complete
                </p>
              </div>
            </div>
            
            <ScrollArea className="flex-1">
              <div className="p-2">
                {onboardingStatus.steps.map((step) => {
                  const StepIcon = iconMap[step.icon];
                  const isSelected = selectedStepId === step.id;
                  
                  return (
                    <div
                      key={step.id}
                      className="group relative"
                    >
                      <button
                        onClick={() => setSelectedStepId(step.id)}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors",
                          isSelected 
                            ? "bg-primary/10 text-primary" 
                            : "hover:bg-muted",
                          step.completed && !isSelected && "text-muted-foreground"
                        )}
                        data-testid={`onboarding-step-${step.id}`}
                      >
                        <div className={cn(
                          "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
                          step.completed 
                            ? "bg-green-100 dark:bg-green-900/30" 
                            : isSelected 
                              ? "bg-primary/20" 
                              : "bg-muted"
                        )}>
                          {step.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                          ) : StepIcon ? (
                            <StepIcon className={cn(
                              "h-4 w-4",
                              isSelected ? "text-primary" : "text-muted-foreground"
                            )} />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={cn(
                            "text-sm font-medium truncate",
                            step.completed && !isSelected && "line-through"
                          )}>
                            {step.title}
                          </p>
                        </div>
                        {isSelected && (
                          <ChevronRight className="h-4 w-4 flex-shrink-0" />
                        )}
                      </button>
                      <Link href={step.route}>
                        <button
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "absolute right-0 top-1/2 -translate-y-1/2 mr-2 p-2 rounded transition-all opacity-0 group-hover:opacity-100",
                            "hover:bg-primary/10 text-primary"
                          )}
                          title={`Go to ${step.title}`}
                          data-testid={`onboarding-step-link-${step.id}`}
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </Link>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
            
            <div className="p-4 border-t">
              <Button 
                variant="ghost" 
                className="w-full text-muted-foreground"
                onClick={handleDismiss}
                data-testid="onboarding-dismiss-button"
              >
                Dismiss for now
              </Button>
            </div>
          </div>
          
          <div className="flex-1 flex flex-col">
            <div className="absolute right-4 top-4 z-10">
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => onOpenChange(false)}
                data-testid="onboarding-close-button"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            
            {selectedStep && content && (
              <div className="flex-1 flex flex-col p-8">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-6">
                    {IconComponent && (
                      <div className={cn(
                        "w-12 h-12 rounded-xl flex items-center justify-center",
                        selectedStep.completed 
                          ? "bg-green-100 dark:bg-green-900/30" 
                          : "bg-primary/10"
                      )}>
                        {selectedStep.completed ? (
                          <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
                        ) : (
                          <IconComponent className="h-6 w-6 text-primary" />
                        )}
                      </div>
                    )}
                    <div>
                      <h3 className="text-xl font-semibold">{selectedStep.title}</h3>
                      <p className="text-muted-foreground">{selectedStep.description}</p>
                    </div>
                  </div>
                  
                  {selectedStep.completed ? (
                    <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-6 mb-6">
                      <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                        <CheckCircle2 className="h-5 w-5" />
                        <span className="font-medium">Completed!</span>
                      </div>
                      <p className="text-sm text-green-600 dark:text-green-500 mt-2">
                        Great job! You've completed this step. You can always go back to make changes.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="bg-muted/50 rounded-lg p-6 mb-6">
                        <h4 className="font-medium mb-3">Why this matters</h4>
                        <p className="text-sm text-muted-foreground">{content.benefits}</p>
                      </div>
                      
                      <div className="space-y-3">
                        <h4 className="font-medium">Tips to get started</h4>
                        {content.tips.map((tip, index) => (
                          <div key={index} className="flex items-start gap-3">
                            <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <span className="text-xs font-medium text-primary">{index + 1}</span>
                            </div>
                            <p className="text-sm text-muted-foreground">{tip}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                
                <div className="pt-6 border-t mt-auto">
                  <Button 
                    onClick={handleStartStep} 
                    className="w-full"
                    data-testid="onboarding-start-step-button"
                  >
                    {selectedStep.completed ? "Review & Edit" : "Get Started"}
                    <ChevronRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
