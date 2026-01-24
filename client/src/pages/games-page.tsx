import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "wouter";
import { Globe, Gamepad2, BarChart3 } from "lucide-react";

export default function GamesPage() {
  const { user } = useAuth();

  const games = [
    {
      name: "World at Work",
      description: "Compete with your team in a global strategy game to dominate regions through productivity and achievements.",
      icon: Globe,
      href: "/war-game",
      color: "bg-blue-500"
    },
    {
      name: "Stock Market Player",
      description: "Start with $25,000 virtual cash and trade real stocks. Compete with your team to see who can build the biggest portfolio!",
      icon: BarChart3,
      href: "/games/stock-market",
      color: "bg-green-500"
    }
  ];

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-6xl">
      <div className="flex items-center gap-3 mb-6">
        <Gamepad2 className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Games</h1>
          <p className="text-muted-foreground">Fun team activities and competitions</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => (
          <Link key={game.href} href={game.href}>
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardHeader>
                <div className={`w-12 h-12 rounded-lg ${game.color} flex items-center justify-center mb-2`}>
                  <game.icon className="h-6 w-6 text-white" />
                </div>
                <CardTitle>{game.name}</CardTitle>
                <CardDescription>{game.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
