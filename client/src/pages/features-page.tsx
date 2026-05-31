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
  Headphones,
  Activity,
  Lightbulb,
  Video,
  Building2,
  Wallet,
  Mail,
  Search,
  Sparkles,
  Trophy
} from "lucide-react";

export default function FeaturesPage() {
  const featurePageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "Features - Family OS Team Management Platform",
    "description": "Explore all features of Family OS: goal management, scorecard analytics, todo management, issue resolution, meeting tools, and team collaboration features.",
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
        "Cross-team metric ownership - any user can own metrics on any team's scorecard",
        "Automatic period rollups (daily → weekly → monthly → quarterly → annual)",
        "Visual indicators for on-track vs. off-track metrics",
        "Pulse metrics with auto-calculations",
        "Historical trend analysis and reporting",
      ]
    },
    {
      icon: <Activity className="h-8 w-8" />,
      title: "Activity Ring Challenges",
      description: "Apple Watch-style productivity rings with team challenges to gamify goal achievement.",
      features: [
        "Nested rings visualization for progress tracking",
        "Team-based challenges to boost engagement",
        "Daily, weekly, and monthly ring completions",
        "Leaderboards and achievement badges",
        "Gamified accountability with rewards",
      ]
    },
    {
      icon: <MessageSquare className="h-8 w-8" />,
      title: "Daily Pulse",
      description: "Smart daily check-ins with AI-powered form pre-fill based on yesterday's activity.",
      features: [
        "Intelligent form pre-fill suggests accomplishments and goals",
        "Team Reports showing work from all colleagues who share a team",
        "Inline metric editing during check-ins",
        "Accomplishment tracking linked to goals",
        "Blocker identification with issue linking",
      ]
    },
    {
      icon: <Sparkles className="h-8 w-8" />,
      title: "AI-Powered Creativity",
      description: "Harness the power of AI to visualize your tasks and accelerate your workflow.",
      features: [
        "Nano Banana: Generate stunning AI images from your todo context using Gemini 2.5 Flash",
        "AI Research Agent: Web search with Perplexity API and automatic citations",
        "AI Prompt Assistant: Get task-specific AI suggestions and help",
        "Smart Daily Pulse pre-fill based on yesterday's accomplishments",
        "AI-powered process map creation and optimization",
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
        "File attachments up to 25MB with object storage",
        "Searchable goal/issue assignment from todo details",
        "Priority levels and due dates",
        "Email-to-todo creation via SendGrid integration",
      ]
    },
    {
      icon: <Lightbulb className="h-8 w-8" />,
      title: "Todo Templates Library",
      description: "Specialized tools to supercharge your todos with frameworks, AI, and visual creativity.",
      features: [
        "Nano Banana: AI image generation from todo and goal context",
        "ICE Framework for collaborative brainstorming with Impact/Confidence/Ease scoring",
        "AI Research Agent for web research with Perplexity API and citations",
        "Meeting Notes template for structured note-taking",
        "Metric Tracker for embedded metric monitoring",
      ]
    },
    {
      icon: <Clock className="h-8 w-8" />,
      title: "Time Tracking",
      description: "Apple Watch-style TimeBoxing widget with nested rings visualization.",
      features: [
        "Start/stop timers for real-time tracking",
        "Manual time entry for flexibility",
        "Nested rings visualization on My Day Zero",
        "Detailed timesheet analytics",
        "Project and task allocation reports",
      ]
    },
    {
      icon: <Video className="h-8 w-8" />,
      title: "Video Conferencing",
      description: "Built-in Daily.co video meetings with personal rooms and recording capabilities.",
      features: [
        "Personal meeting rooms for each user",
        "Recording with cloud storage",
        "Transcription with synchronized playback",
        "Screen sharing and collaboration",
        "Integrated with meeting management",
      ]
    },
    {
      icon: <GitBranch className="h-8 w-8" />,
      title: "Process Mapping",
      description: "Visual workflow tool for documenting and optimizing business processes.",
      features: [
        "Visual stage-based process diagrams",
        "Seat ownership for accountability",
        "Multi-team process mapping",
        "Pre-built templates for common workflows",
        "AI-powered process creation and management",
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
      icon: <Building2 className="h-8 w-8" />,
      title: "Multi-Organization Support",
      description: "Manage multiple companies with a single login and seamless switching.",
      features: [
        "Create and manage multiple organizations",
        "Single email/login for all companies",
        "Seamless organization switching via sidebar",
        "Full data isolation between organizations",
        "Role-based access per organization",
      ]
    },
    {
      icon: <Zap className="h-8 w-8" />,
      title: "AI Assistant",
      description: "Cross-team knowledge search with real-time updates and AI-powered features.",
      features: [
        "Cross-team knowledge search",
        "Real-time updates via WebSockets",
        "AI-powered process map creation",
        "Ownership-based access control",
        "Context-aware suggestions",
      ]
    },
    {
      icon: <Globe className="h-8 w-8" />,
      title: "AI Agent (Perplexity)",
      description: "Intelligent AI agent powered by Perplexity for real-time web research and fact-checked answers.",
      features: [
        "Live internet search for current events and real-time data",
        "Automatic source citations for verified information",
        "Research assistant for todos, goals, and issues",
        "Voice and chat interfaces with web search capability",
        "Context-aware research tailored to your workflow",
      ]
    },
    {
      icon: <Calendar className="h-8 w-8" />,
      title: "Calendar Integration",
      description: "Read-only Google Calendar integration with world clock for distributed teams.",
      features: [
        "Read-only Google Calendar display",
        "World clock for distributed teams",
        "Schedule visibility alongside tasks",
        "Meeting scheduling coordination",
        "Time zone coordination",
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
      icon: <Wallet className="h-8 w-8" />,
      title: "Apple Wallet Integration",
      description: "Family OS pass for iPhone with push notifications for key updates.",
      features: [
        "Add Family OS pass to Apple Wallet",
        "Push notifications for comment mentions",
        "Alerts for todo assignments and reassignments",
        "Quick access from lock screen",
        "Secure certificate-based authentication",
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
    {
      icon: <Trophy className="h-8 w-8" />,
      title: "Gamification & Badges",
      description: "Motivate your team with custom badges, achievements, and recognition systems.",
      features: [
        "Create custom badges with uploaded graphics",
        "Award badges to team members for accomplishments",
        "Trophy shelf displays earned badges on dashboard",
        "Personal trophy case for all achievements",
        "Admin controls for badge creation and assignment",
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
      description: "Apple Wallet push notifications for mentions, assignments, and key updates.",
    },
    {
      icon: <Activity className="h-6 w-6" />,
      title: "Gamified Productivity",
      description: "Activity Ring Challenges with team competitions and achievement rewards.",
    },
    {
      icon: <Search className="h-6 w-6" />,
      title: "AI Research Agent",
      description: "Web research powered by Perplexity API with citation support in todo templates.",
    },
    {
      icon: <Building2 className="h-6 w-6" />,
      title: "Multi-Organization",
      description: "Manage multiple companies with a single login and seamless switching.",
    },
    {
      icon: <Mail className="h-6 w-6" />,
      title: "Email-to-Todo",
      description: "Forward emails to automatically create todos with SendGrid inbound parsing.",
    },
    {
      icon: <Repeat className="h-6 w-6" />,
      title: "Recurring Workflows",
      description: "Automate repetitive tasks with smart recurring todo creation and reminders.",
    },
    {
      icon: <Lock className="h-6 w-6" />,
      title: "Enterprise Security",
      description: "Role-based access control, data isolation, and secure session-based authentication.",
    },
  ];

  return (
    <>
      <SEOHead
        title="Features - Family OS Team Management Platform & Tools"
        description="Comprehensive features: goal tracking, scorecards, activity ring challenges, AI-powered daily pulse, todo templates with ICE framework, video conferencing, process mapping, and multi-organization support."
        keywords="team management features, goal tracking software, OKR features, scorecard software, activity ring challenges, todo templates, ICE framework, AI research agent, video conferencing, process mapping, multi-organization, apple wallet integration, daily pulse, team collaboration platform"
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
                <div className="flex items-center space-x-2 cursor-pointer" role="img" aria-label="Family OS Logo">
                  <div className="w-9 h-9 bg-black flex items-center justify-center border-2 border-black">
                    <div className="w-7 h-7 border-2 border-white flex items-center justify-center bg-black">
                      <span className="text-white font-bold text-xl">0</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-foreground leading-none">Family OS</div>
                    <div className="text-[10px] font-semibold text-muted-foreground tracking-wider">FAMILY OPERATING SYSTEM</div>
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
              Family OS provides all the tools modern teams need to set goals, track progress, 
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
            Join teams already achieving breakthrough results with Family OS.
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
              <div className="flex items-center space-x-2 mb-4" role="img" aria-label="Family OS Logo">
                <div className="w-9 h-9 bg-black flex items-center justify-center border-2 border-black">
                  <div className="w-7 h-7 border-2 border-white flex items-center justify-center bg-black">
                    <span className="text-white font-bold text-xl">0</span>
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-foreground leading-none">Family OS</div>
                  <div className="text-[10px] font-semibold text-muted-foreground tracking-wider">FAMILY OPERATING SYSTEM</div>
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
            <p>&copy; 2025 Family OS. All rights reserved.</p>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
