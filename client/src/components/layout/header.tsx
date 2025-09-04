import { Button } from "@/components/ui/button";
import { Plus, Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface HeaderProps {
  onNewItem: () => void;
}

export default function Header({ onNewItem }: HeaderProps) {
  return (
    <header className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-card-foreground">Team Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here's what's happening with your team.</p>
        </div>
        <div className="flex items-center space-x-4">
          <Button 
            onClick={onNewItem}
            className="bg-primary text-primary-foreground hover:opacity-90"
            data-testid="button-new-item"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Item
          </Button>
          <div className="relative">
            <Button 
              variant="ghost" 
              size="icon"
              className="relative text-muted-foreground hover:text-card-foreground"
              data-testid="button-notifications"
            >
              <Bell className="w-5 h-5" />
              <Badge 
                variant="destructive" 
                className="absolute -top-1 -right-1 w-5 h-5 p-0 flex items-center justify-center text-xs"
              >
                3
              </Badge>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
