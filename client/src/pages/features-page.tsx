import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SEOHead } from "@/components/seo-head";
import { 
  Target, 
  Users, 
  CheckCircle2, 
  TrendingUp, 
  Calendar, 
  FileText,
  Zap,
  Shield,
  BarChart3,
  ArrowRight,
  LogIn,
  Clock,
  MessageSquare,
  Bell,
  Smartphone,
  GitBranch,
  Lock,
  Globe,
  Repeat,
  Headphones
} from "lucide-react";

export default function FeaturesPage() {
  const featurePageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "Features - DayZero Team Management Platform",
    "description": "Explore all features of DayZero: goal management, scorecard analytics, todo management, issue resolution, meeting tools, and team collaboration features.",
    "url": "https://dayzero.team/features",
    "breadcrumb": {
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Home",
          "item": "https://dayzero.team"
        },
        {
          "@type": "ListItem",
          "position": 2,
          "name": "Features",
          "item": "https://dayzero.team/features"
        }
      ]
    }
  };

  const coreFeatures = [
    {
      icon: <Target className="h-8 w-8" />,
      title: "Goals",
      description: "Set and track short-term and long-term goals with comprehensive goal management.",
      features: [
        "Short-term and long-term goal tracking",
        "Hierarchical goal structures aligned with vision",
        "Progress tracking with real-time updates",
        "3-year vision mapping for strategic planning",
        "Quarterly and annual goal cycles",
      ]
    },
    {
      icon: <BarChart3 className="h-8 w-8" />,
      title: "Scorecard",
      description: "Monitor key metrics across daily, weekly, monthly, quarterly, and annual periods.",
      features: [
        "Customizable metrics for each team",
        "Automatic period rollups (daily → weekly → monthly → quarterly → annual)",
        "Visual indicators for on-track vs. off-track metrics",
        "Historical trend analysis",
        "Export capabilities for reporting",
      ]
    },
    {
      icon: <FileText className="h-8 w-8" />,
      title: "Issue Management",
      description: "Identify, discuss, and solve problems systematically with structured methodology.",
      features: [
        "Structured issue identification",
        "Discussion threads and comments",
        "Solution tracking and implementation",
        "Issue prioritization and categorization",
        "Resolution history and learnings",
      ]
    },
    {
      icon: <CheckCircle2 className="h-8 w-8" />,
      title: "Todo Management",
      description: "Never miss a deadline with powerful task management and smart scheduling.",
      features: [
        "Recurring todos with flexible scheduling",
        "Priority levels and due dates",
        "Task dependencies and subtasks",
        "Assignment to team members",
        "Email integration for quick todo creation",
      ]
    },
    {
      icon: <Users className="h-8 w-8" />,
      title: "Accountability Chart",
      description: "Define roles and responsibilities with visual organizational accountability charts.",
      features: [
        "Visual organizational structure",
        "Clear role definitions and responsibilities",
        "Seat assignment and ownership",
        "Cross-functional team visibility",
        "Real-time chart updates",
      ]
    },
    {
      icon: <Zap className="h-8 w-8" />,
      title: "AI Assistant",
      description: "Get intelligent help with planning, notes, and task prioritization using AI.",
      features: [
        "Smart goal setting assistance",
        "Automated meeting notes and summaries",
        "Task prioritization recommendations",
        "Natural language queries",
        "Context-aware suggestions",
      ]
    },
    {
      icon: <Calendar className="h-8 w-8" />,
      title: "Calendar",
      description: "Integrated calendar with scheduling and time zone management for distributed teams.",
      features: [
        "Integrated calendar view",
        "Google Calendar integration",
        "World clock for distributed teams",
        "Meeting scheduling",
        "Time zone coordination",
      ]
    },
    {
      icon: <FileText className="h-8 w-8" />,
      title: "Knowledge Base",
      description: "Centralized documentation and knowledge sharing for your entire organization.",
      features: [
        "Centralized document repository",
        "Team knowledge sharing",
        "Search and discovery",
        "Version control",
        "Organized by topics and categories",
      ]
    },
    {
      icon: <Users className="h-8 w-8" />,
      title: "Team Collaboration",
      description: "Foster seamless collaboration with real-time updates and shared resources.",
      features: [
        "Real-time team updates",
        "Shared resources and documents",
        "Team member directories",
        "Cross-team visibility",
        "Activity feeds and notifications",
      ]
    },
    {
      icon: <Calendar className="h-8 w-8" />,
      title: "Meeting Management",
      description: "Run effective meetings with structured agendas and automatic content display.",
      features: [
        "Weekly Pulse meeting templates",
        "Real-time agenda tracking",
        "Automatic section transitions",
        "Meeting notes and action items",
        "Attendee tracking and participation",
      ]
    },
    {
      icon: <Headphones className="h-8 w-8" />,
      title: "Limitless AI Integration",
      description: "Connect your Limitless AI pendant to seamlessly integrate conversation recordings into your workflow.",
      features: [
        "View and search your Limitless lifelogs",
        "Create todos directly from conversation recordings",
        "Secure personal API key integration",
        "Full conversation transcripts and metadata",
        "Time-stamped recording details",
      ]
    },
  ];

  const platformFeatures = [
    {
      icon: <Smartphone className="h-6 w-6" />,
      title: "Mobile-First PWA",
      description: "Works seamlessly on any device with offline capabilities and native app feel.",
    },
    {
      icon: <Bell className="h-6 w-6" />,
      title: "Smart Notifications",
      description: "Stay informed with intelligent notifications for deadlines, updates, and mentions.",
    },
    {
      icon: <Clock className="h-6 w-6" />,
      title: "Time Tracking",
      description: "Built-in timesheet functionality to track hours across projects and tasks.",
    },
    {
      icon: <MessageSquare className="h-6 w-6" />,
      title: "AI Assistant",
      description: "Get help with goal setting, meeting notes, and task prioritization using AI.",
    },
    {
      icon: <Globe className="h-6 w-6" />,
      title: "World Clock",
      description: "Coordinate across time zones with integrated world clock for distributed teams.",
    },
    {
      icon: <Repeat className="h-6 w-6" />,
      title: "Recurring Workflows",
      description: "Automate repetitive tasks with smart recurring todo creation and reminders.",
    },
    {
      icon: <Lock className="h-6 w-6" />,
      title: "Enterprise Security",
      description: "Bank-level encryption, role-based access control, and secure authentication.",
    },
    {
      icon: <GitBranch className="h-6 w-6" />,
      title: "Knowledge Base",
      description: "Centralized documentation and knowledge sharing for your entire organization.",
    },
  ];

  return (
    <>
      <SEOHead
        title="Features - DayZero Team Management Platform & Tools"
        description="Comprehensive features: goal tracking, scorecards, todos, issue resolution, meeting tools, and team collaboration. Everything your team needs in one platform."
        keywords="team management features, goal tracking software, OKR features, scorecard software, todo management system, issue tracking features, meeting management tools, team collaboration platform"
        structuredData={featurePageSchema}
        url="https://dayzero.team/features"
      />
      <div className="min-h-screen bg-background">
        {/* Navigation */}
      <nav className="border-b bg-white dark:bg-gray-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href="/">
                <div className="flex items-center space-x-2 cursor-pointer" role="img" aria-label="DayZero Logo">
                  <div className="w-9 h-9 bg-black flex items-center justify-center border-2 border-black">
                    <div className="w-7 h-7 border-2 border-white flex items-center justify-center bg-black">
                      <span className="text-white font-bold text-xl">0</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-foreground leading-none">DayZero</div>
                    <div className="text-[10px] font-semibold text-muted-foreground tracking-wider">.TEAM</div>
                  </div>
                </div>
              </Link>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/">
                <Button variant="ghost" size="sm">
                  Home
                </Button>
              </Link>
              <Link href="/features">
                <Button variant="ghost" size="sm">
                  Features
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="ghost" size="sm" data-testid="button-nav-login">
                  <LogIn className="h-4 w-4 mr-2" />
                  Login
                </Button>
              </Link>
              <Link href="/login">
                <Button size="sm" data-testid="button-nav-get-started">
                  Get Started
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-20 sm:py-32 bg-gradient-to-b from-muted/50 to-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <Badge className="mb-4" variant="secondary">
              Comprehensive Feature Set
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              Everything Your Team Needs
              <br />
              <span className="text-primary">In One Platform</span>
            </h1>
            <p className="text-xl text-muted-foreground max-w-3xl mx-auto mb-8">
              DayZero provides all the tools modern teams need to set goals, track progress, 
              and achieve breakthrough results—from day zero to long-term success.
            </p>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Core Features
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Powerful tools designed to drive team performance and accountability.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {coreFeatures.map((feature, index) => (
              <Card key={index} className="border-2">
                <CardHeader>
                  <div className="w-14 h-14 bg-primary/10 rounded-lg flex items-center justify-center text-primary mb-4">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-2xl">{feature.title}</CardTitle>
                  <CardDescription className="text-base">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {feature.features.map((item, idx) => (
                      <li key={idx} className="flex items-start">
                        <CheckCircle2 className="h-5 w-5 text-primary mr-2 mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-muted-foreground">{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section className="py-20 bg-muted/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Platform Capabilities
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Built for modern teams with enterprise-grade features and consumer-grade usability.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {platformFeatures.map((feature, index) => (
              <Card key={index} className="text-center hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center text-primary mx-auto mb-3">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Integration Section */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-r from-primary/10 to-primary/5 rounded-2xl p-12">
            <div className="max-w-3xl mx-auto text-center">
              <Zap className="h-12 w-12 text-primary mx-auto mb-6" />
              <h2 className="text-3xl font-bold mb-4">
                Powerful Integrations
              </h2>
              <p className="text-lg text-muted-foreground mb-8">
                Connect with the tools you already use: Google Calendar, Email, and more. 
                Our open API allows for custom integrations tailored to your workflow.
              </p>
              <div className="flex flex-wrap justify-center gap-4">
                <Badge variant="secondary" className="px-4 py-2">Google Calendar</Badge>
                <Badge variant="secondary" className="px-4 py-2">Email Integration</Badge>
                <Badge variant="secondary" className="px-4 py-2">Limitless AI</Badge>
                <Badge variant="secondary" className="px-4 py-2">REST API</Badge>
                <Badge variant="secondary" className="px-4 py-2">Webhooks</Badge>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-primary text-primary-foreground">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            Ready to Get Started?
          </h2>
          <p className="text-xl mb-8 opacity-90">
            Join teams already achieving breakthrough results with DayZero.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/login">
              <Button size="lg" variant="secondary" className="text-lg px-8" data-testid="button-cta-get-started">
                Start Free Trial
                <ArrowRight className="h-5 w-5 ml-2" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" className="text-lg px-8 bg-transparent border-2 border-primary-foreground text-primary-foreground hover:bg-primary-foreground/10">
                View Demo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-white dark:bg-gray-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="col-span-1 md:col-span-2">
              <div className="flex items-center space-x-2 mb-4" role="img" aria-label="DayZero Logo">
                <div className="w-9 h-9 bg-black flex items-center justify-center border-2 border-black">
                  <div className="w-7 h-7 border-2 border-white flex items-center justify-center bg-black">
                    <span className="text-white font-bold text-xl">0</span>
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-foreground leading-none">DayZero</div>
                  <div className="text-[10px] font-semibold text-muted-foreground tracking-wider">.TEAM</div>
                </div>
              </div>
              <p className="text-muted-foreground mb-4 max-w-md">
                The modern team management platform built for high-performing organizations.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-4">Product</h3>
              <ul className="space-y-2 text-muted-foreground">
                <li><Link href="/features" className="hover:text-foreground transition-colors">Features</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition-colors">Pricing</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition-colors">Demo</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-4">Company</h3>
              <ul className="space-y-2 text-muted-foreground">
                <li><Link href="/login" className="hover:text-foreground transition-colors">About</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition-colors">Contact</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition-colors">Login</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t mt-12 pt-8 text-center text-muted-foreground">
            <p>&copy; 2025 DayZero. All rights reserved.</p>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
