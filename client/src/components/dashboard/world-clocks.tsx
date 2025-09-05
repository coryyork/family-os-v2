import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Clock, Plus, X, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

interface WorldClock {
  id: string;
  city: string;
  timezone: string;
  time: string;
  date: string;
}

interface CityOption {
  name: string;
  timezone: string;
}

const popularCities: CityOption[] = [
  { name: "New York", timezone: "America/New_York" },
  { name: "London", timezone: "Europe/London" },
  { name: "Tokyo", timezone: "Asia/Tokyo" },
  { name: "Paris", timezone: "Europe/Paris" },
  { name: "Sydney", timezone: "Australia/Sydney" },
  { name: "Dubai", timezone: "Asia/Dubai" },
  { name: "Singapore", timezone: "Asia/Singapore" },
  { name: "Los Angeles", timezone: "America/Los_Angeles" },
  { name: "Mumbai", timezone: "Asia/Kolkata" },
  { name: "Berlin", timezone: "Europe/Berlin" },
  { name: "Hong Kong", timezone: "Asia/Hong_Kong" },
  { name: "Toronto", timezone: "America/Toronto" },
  { name: "Moscow", timezone: "Europe/Moscow" },
  { name: "Beijing", timezone: "Asia/Shanghai" },
  { name: "São Paulo", timezone: "America/Sao_Paulo" },
];

export default function WorldClocks() {
  const [clocks, setClocks] = useState<WorldClock[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isAddingClock, setIsAddingClock] = useState(false);

  // Filter cities based on search term
  const filteredCities = popularCities.filter(city =>
    city.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Update times every second
  useEffect(() => {
    const updateTimes = () => {
      setClocks(prevClocks =>
        prevClocks.map(clock => ({
          ...clock,
          time: new Intl.DateTimeFormat('en-US', {
            timeZone: clock.timezone,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          }).format(new Date()),
          date: new Intl.DateTimeFormat('en-US', {
            timeZone: clock.timezone,
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }).format(new Date()),
        }))
      );
    };

    // Initial update
    updateTimes();

    // Update every second
    const interval = setInterval(updateTimes, 1000);

    return () => clearInterval(interval);
  }, [clocks.length]);

  const addClock = (city: CityOption) => {
    const newClock: WorldClock = {
      id: Date.now().toString(),
      city: city.name,
      timezone: city.timezone,
      time: "",
      date: "",
    };

    setClocks(prev => [...prev, newClock]);
    setSearchTerm("");
    setShowSuggestions(false);
    setIsAddingClock(false);
  };

  const removeClock = (id: string) => {
    setClocks(prev => prev.filter(clock => clock.id !== id));
  };

  const handleInputFocus = () => {
    setShowSuggestions(true);
    setIsAddingClock(true);
  };

  const handleInputBlur = () => {
    // Delay hiding suggestions to allow for click events
    setTimeout(() => {
      setShowSuggestions(false);
      if (!searchTerm) {
        setIsAddingClock(false);
      }
    }, 200);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-card-foreground">World Clocks</h3>
        {!isAddingClock && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAddingClock(true)}
            data-testid="button-add-world-clock"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Clock
          </Button>
        )}
      </div>

      {/* Add new clock input */}
      {isAddingClock && (
        <div className="relative">
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            placeholder="Search for a city..."
            className="mb-2"
            data-testid="input-city-search"
          />
          
          {showSuggestions && filteredCities.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-background border rounded-md shadow-lg z-10 max-h-48 overflow-y-auto">
              {filteredCities.map((city) => (
                <button
                  key={city.name}
                  onClick={() => addClock(city)}
                  className="w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2"
                  data-testid={`option-city-${city.name.toLowerCase().replace(/\s+/g, '-')}`}
                >
                  <Globe className="h-4 w-4 text-gray-400" />
                  <span>{city.name}</span>
                  <span className="text-sm text-gray-500 ml-auto">
                    {city.timezone.split('/')[1]?.replace('_', ' ')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* World clocks grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {clocks.map((clock) => (
          <Card key={clock.id} data-testid={`card-world-clock-${clock.id}`}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-muted-foreground text-sm font-medium">{clock.city}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeClock(clock.id)}
                      className="h-6 w-6 p-0 hover:bg-red-100 hover:text-red-600"
                      data-testid={`button-remove-clock-${clock.id}`}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                  <p className="text-2xl font-bold text-card-foreground" data-testid={`text-clock-time-${clock.id}`}>
                    {clock.time}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1" data-testid={`text-clock-date-${clock.id}`}>
                    {clock.date}
                  </p>
                </div>
                <div 
                  className="p-3 rounded-full opacity-10 ml-4"
                  style={{ backgroundColor: "hsl(203.8863, 88.2845%, 53.1373%)" }}
                >
                  <Clock className="text-lg" style={{ color: "hsl(203.8863, 88.2845%, 53.1373%)" }} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {/* Empty state */}
        {clocks.length === 0 && !isAddingClock && (
          <Card className="col-span-full" data-testid="card-empty-world-clocks">
            <CardContent className="p-6">
              <div className="text-center text-muted-foreground">
                <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">No world clocks added</p>
                <p className="text-sm">Click "Add Clock" to start tracking time in different cities around the world.</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}