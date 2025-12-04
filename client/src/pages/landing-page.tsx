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
  Headphones,
  Clock,
  MessageSquare,
  Activity,
  Lightbulb,
  Building2,
  Wallet,
  Video,
  GitBranch,
  Mail
} from "lucide-react";
import heroImage from "@assets/stock_images/diverse_team_collabo_65148d16.jpg";
import meetingImage from "@assets/stock_images/business_team_meetin_f5469ec8.jpg";
import workingImage from "@assets/stock_images/professional_woman_w_8c39607a.jpg";
import celebratingImage from "@assets/stock_images/team_celebrating_suc_5573c2af.jpg";

export default function LandingPage() {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "DayZero",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web, iOS, Android",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD",
      "description": "Free trial available"
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "ratingCount": "150"
    },
    "provider": {
      "@type": "Organization",
      "name": "DayZero",
      "url": "https://dayzero.team",
      "logo": "https://dayzero.team/logo.png",
      "description": "Modern team management platform built for high-performing organizations",
      "foundingDate": "2024",
      "sameAs": [
        "https://twitter.com/dayzero",
        "https://linkedin.com/company/dayzero"
      ]
    },
    "featureList": [
      "Goal Management & OKR Tracking",
      "Scorecard Analytics",
      "Team Collaboration Tools",
      "Meeting Management",
      "Issue Tracking & Resolution",
      "Todo Management",
      "Time Tracking",
      "Daily Pulse Check-ins",
      "Accountability Charts",
      "Activity Ring Challenges",
      "Todo Templates Library",
      "Video Conferencing",
      "Process Mapping",
      "Multi-Organization Support",
      "Apple Wallet Integration",
      "Limitless AI Integration"
    ]
  };
  const features = [
    {
      icon: <Target className="h-6 w-6" />,
      title: "Goals",
      description: "Set and track short-term and long-term goals with our comprehensive goal management system.",
    },
    {
      icon: <BarChart3 className="h-6 w-6" />,
      title: "Scorecard",
      description: "Monitor key metrics with daily, weekly, and quarterly scorecards. Any user can own metrics on any team's scorecard.",
    },
    {
      icon: <Activity className="h-6 w-6" />,
      title: "Activity Ring Challenges",
      description: "Apple Watch-style productivity rings with team challenges to gamify goal achievement and boost engagement.",
    },
    {
      icon: <FileText className="h-6 w-6" />,
      title: "Issue Management",
      description: "Identify, discuss, and solve problems systematically with structured issue resolution.",
    },
    {
      icon: <CheckCircle2 className="h-6 w-6" />,
      title: "Todo Management",
      description: "Never miss a deadline with powerful task management, recurring todos, and file attachments.",
    },
    {
      icon: <Lightbulb className="h-6 w-6" />,
      title: "Todo Templates Library",
      description: "Specialized tools like ICE Framework for brainstorming, AI Research Agent for web research, and Metric Tracker.",
    },
    {
      icon: <Clock className="h-6 w-6" />,
      title: "Time Tracking",
      description: "Apple Watch-style TimeBoxing widget with nested rings visualization and manual time entry.",
    },
    {
      icon: <MessageSquare className="h-6 w-6" />,
      title: "Daily Pulse",
      description: "Smart daily check-ins with AI-powered form pre-fill that suggests accomplishments and goals based on yesterday's activity.",
    },
    {
      icon: <Video className="h-6 w-6" />,
      title: "Video Conferencing",
      description: "Built-in video meetings with personal rooms, recording, and transcription with synchronized playback.",
    },
    {
      icon: <GitBranch className="h-6 w-6" />,
      title: "Process Mapping",
      description: "Visual workflow tool with seat ownership, multi-team mapping, templates, and detailed stage management.",
    },
    {
      icon: <Users className="h-6 w-6" />,
      title: "Accountability Chart",
      description: "Define roles, responsibilities, and organizational structure with visual accountability charts.",
    },
    {
      icon: <Building2 className="h-6 w-6" />,
      title: "Multi-Organization",
      description: "Manage multiple companies with a single login. Switch between organizations seamlessly with full data isolation.",
    },
    {
      icon: <Zap className="h-6 w-6" />,
      title: "AI Assistant",
      description: "Cross-team knowledge search, real-time updates, and AI-powered process map creation with ownership-based access.",
    },
    {
      icon: <Calendar className="h-6 w-6" />,
      title: "Google Calendar",
      description: "Read-only Google Calendar integration to view your schedule alongside tasks and meetings.",
    },
    {
      icon: <Mail className="h-6 w-6" />,
      title: "Email-to-Todo",
      description: "Forward emails to create todos automatically. SendGrid integration for seamless task capture.",
    },
    {
      icon: <Calendar className="h-6 w-6" />,
      title: "Meeting Management",
      description: "Run effective meetings with structured agendas and automatic content display.",
    },
    {
      icon: <Wallet className="h-6 w-6" />,
      title: "Apple Wallet Pass",
      description: "Day Zero pass for iPhone with push notifications for mentions, todo assignments, and updates.",
    },
    {
      icon: <Headphones className="h-6 w-6" />,
      title: "Limitless AI",
      description: "Connect your Limitless AI pendant to access and manage your recorded conversations and insights.",
      link: "https://limitless.ai",
      linkText: "Learn more about Limitless AI",
    },
  ];

  const benefits = [
    {
      icon: <Zap className="h-5 w-5" />,
      title: "Increase Productivity",
      stat: "35%",
      description: "Average productivity increase within first quarter",
    },
    {
      icon: <TrendingUp className="h-5 w-5" />,
      title: "Better Alignment",
      stat: "90%",
      description: "Teams report improved goal alignment",
    },
    {
      icon: <Shield className="h-5 w-5" />,
      title: "Enterprise Ready",
      stat: "99.9%",
      description: "Uptime guarantee for your mission-critical workflows",
    },
  ];

  return (
    <>
      <SEOHead
        title="DayZero - Team Management Platform | Drive Performance"
        description="Team management platform with goal tracking, activity ring challenges, AI-powered daily pulse, todo templates with ICE framework, video conferencing, process mapping, and multi-organization support. Drive team performance today."
        keywords="team management software, goal tracking, OKR software, activity ring challenges, todo templates, ICE framework, AI research agent, video conferencing, process mapping, multi-organization, apple wallet, daily pulse, scorecard analytics, team collaboration"
        structuredData={organizationSchema}
        url="https://dayzero.team"
      />
      <div className="min-h-screen bg-background">
        {/* Navigation */}
      <nav className="border-b bg-white dark:bg-gray-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-8">
              <div className="flex items-center space-x-2" role="img" aria-label="DayZero Logo">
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
              <Link href="/features">
                <Button variant="ghost" size="sm">
                  Features
                </Button>
              </Link>
            </div>
            <div className="flex items-center gap-4">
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
      <section className="relative py-20 sm:py-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <Badge className="mb-4" variant="secondary">
                Modern Team Management Platform
              </Badge>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6">
                Drive Team Performance
                <br />
                <span className="text-primary">From Day Zero</span>
              </h1>
              <p className="text-xl text-muted-foreground mb-8">
                The all-in-one platform to set goals, track progress, and achieve breakthrough results. 
                Built for teams who want to move faster and accomplish more.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Link href="/login">
                  <Button size="lg" className="w-full sm:w-auto" data-testid="button-hero-get-started">
                    Get Started Free
                    <ArrowRight className="h-5 w-5 ml-2" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline" className="w-full sm:w-auto" data-testid="button-hero-login">
                    Sign In
                  </Button>
                </Link>
              </div>
            </div>
            <div className="hidden lg:block">
              <img 
                src={heroImage} 
                alt="Diverse team collaborating in a modern office" 
                className="rounded-2xl shadow-2xl w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section with Images */}
      <section className="py-20 bg-white dark:bg-gray-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Built for High-Performing Teams
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Join teams around the world who are achieving breakthrough results with DayZero
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="mb-6 overflow-hidden rounded-xl">
                <img 
                  src={meetingImage} 
                  alt="Team planning strategy together" 
                  className="w-full h-64 object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
              <h3 className="text-xl font-semibold mb-3">Plan Together</h3>
              <p className="text-muted-foreground">
                Align your team with clear goals, structured meetings, and collaborative planning tools
              </p>
            </div>
            
            <div className="text-center">
              <div className="mb-6 overflow-hidden rounded-xl">
                <img 
                  src={workingImage} 
                  alt="Professional working productively" 
                  className="w-full h-64 object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
              <h3 className="text-xl font-semibold mb-3">Execute Efficiently</h3>
              <p className="text-muted-foreground">
                Track todos, manage time, and stay focused on what matters most with powerful productivity tools
              </p>
            </div>
            
            <div className="text-center">
              <div className="mb-6 overflow-hidden rounded-xl">
                <img 
                  src={celebratingImage} 
                  alt="Team celebrating success" 
                  className="w-full h-64 object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
              <h3 className="text-xl font-semibold mb-3">Achieve Results</h3>
              <p className="text-muted-foreground">
                Monitor progress with scorecards, celebrate wins, and drive continuous improvement
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-20 bg-muted/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Everything Your Team Needs
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Comprehensive tools to manage goals, track metrics, and drive accountability across your organization.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <Card key={index} className="border-2 hover:border-primary/50 transition-all">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center text-primary mb-4">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-xl">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-base">
                    {feature.description}
                  </CardDescription>
                  {feature.link && (
                    <a 
                      href={feature.link} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-primary hover:underline mt-3"
                      data-testid={`link-feature-${index}`}
                    >
                      {feature.linkText}
                      <ArrowRight className="h-4 w-4 ml-1" />
                    </a>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Proven Results
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Join hundreds of high-performing teams achieving their goals with Day Zero.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {benefits.map((benefit, index) => (
              <Card key={index} className="text-center">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center text-primary mx-auto mb-4">
                    {benefit.icon}
                  </div>
                  <div className="text-4xl font-bold text-primary mb-2">{benefit.stat}</div>
                  <CardTitle className="text-lg">{benefit.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">{benefit.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-primary text-primary-foreground">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            Ready to Transform Your Team?
          </h2>
          <p className="text-xl mb-8 opacity-90">
            Start your journey to breakthrough performance today. No credit card required.
          </p>
          <Link href="/login">
            <Button size="lg" variant="secondary" className="text-lg px-8" data-testid="button-cta-get-started">
              Get Started Now
              <ArrowRight className="h-5 w-5 ml-2" />
            </Button>
          </Link>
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
            <p>&copy; 2025 Day Zero. All rights reserved.</p>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
