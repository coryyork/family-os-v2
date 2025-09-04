import { Button } from "@/components/ui/button";
import { Plus, Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface HeaderProps {
  onNewItem: () => void;
}

export default function Header({ onNewItem }: HeaderProps) {
  return (
    <header className="bg-card border-b border-border px-4 sm:px-6 py-3 sm:py-4">
      <div className="flex items-center justify-between">
        <div className="flex-1 min-w-0 ml-12 md:ml-0">
          <h1 className="text-lg sm:text-2xl font-bold text-card-foreground truncate">Team Dashboard</h1>
          <p className="text-sm text-muted-foreground hidden sm:block">Welcome back! Here's what's happening with your team.</p>
        </div>
        <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
          <Button 
            onClick={onNewItem}
            className="bg-primary text-primary-foreground hover:opacity-90"
            size="sm"
            data-testid="button-new-item"
          >
            <Plus className="w-4 h-4 sm:mr-2" />
            <span className="hidden sm:inline">New Item</span>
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
