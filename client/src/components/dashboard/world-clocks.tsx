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

// Comprehensive city database with timezone mappings
const worldCities: CityOption[] = [
  // Major cities and capitals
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
  
  // North America
  { name: "Vancouver", timezone: "America/Vancouver" },
  { name: "Montreal", timezone: "America/Montreal" },
  { name: "Chicago", timezone: "America/Chicago" },
  { name: "Boston", timezone: "America/New_York" },
  { name: "Miami", timezone: "America/New_York" },
  { name: "San Francisco", timezone: "America/Los_Angeles" },
  { name: "Seattle", timezone: "America/Los_Angeles" },
  { name: "Denver", timezone: "America/Denver" },
  { name: "Phoenix", timezone: "America/Phoenix" },
  { name: "Las Vegas", timezone: "America/Los_Angeles" },
  { name: "Mexico City", timezone: "America/Mexico_City" },
  { name: "Guadalajara", timezone: "America/Mexico_City" },
  
  // South America
  { name: "Buenos Aires", timezone: "America/Argentina/Buenos_Aires" },
  { name: "Rio de Janeiro", timezone: "America/Sao_Paulo" },
  { name: "Lima", timezone: "America/Lima" },
  { name: "Bogotá", timezone: "America/Bogota" },
  { name: "Santiago", timezone: "America/Santiago" },
  { name: "Caracas", timezone: "America/Caracas" },
  { name: "Montevideo", timezone: "America/Montevideo" },
  
  // Europe
  { name: "Madrid", timezone: "Europe/Madrid" },
  { name: "Rome", timezone: "Europe/Rome" },
  { name: "Amsterdam", timezone: "Europe/Amsterdam" },
  { name: "Vienna", timezone: "Europe/Vienna" },
  { name: "Brussels", timezone: "Europe/Brussels" },
  { name: "Zurich", timezone: "Europe/Zurich" },
  { name: "Stockholm", timezone: "Europe/Stockholm" },
  { name: "Copenhagen", timezone: "Europe/Copenhagen" },
  { name: "Oslo", timezone: "Europe/Oslo" },
  { name: "Helsinki", timezone: "Europe/Helsinki" },
  { name: "Warsaw", timezone: "Europe/Warsaw" },
  { name: "Prague", timezone: "Europe/Prague" },
  { name: "Budapest", timezone: "Europe/Budapest" },
  { name: "Athens", timezone: "Europe/Athens" },
  { name: "Lisbon", timezone: "Europe/Lisbon" },
  { name: "Dublin", timezone: "Europe/Dublin" },
  { name: "Edinburgh", timezone: "Europe/London" },
  { name: "Manchester", timezone: "Europe/London" },
  { name: "Barcelona", timezone: "Europe/Madrid" },
  { name: "Milan", timezone: "Europe/Rome" },
  { name: "Munich", timezone: "Europe/Berlin" },
  { name: "Frankfurt", timezone: "Europe/Berlin" },
  { name: "Geneva", timezone: "Europe/Zurich" },
  
  // Asia
  { name: "Shanghai", timezone: "Asia/Shanghai" },
  { name: "Seoul", timezone: "Asia/Seoul" },
  { name: "Bangkok", timezone: "Asia/Bangkok" },
  { name: "Jakarta", timezone: "Asia/Jakarta" },
  { name: "Manila", timezone: "Asia/Manila" },
  { name: "Kuala Lumpur", timezone: "Asia/Kuala_Lumpur" },
  { name: "Ho Chi Minh City", timezone: "Asia/Ho_Chi_Minh" },
  { name: "Taipei", timezone: "Asia/Taipei" },
  { name: "Delhi", timezone: "Asia/Kolkata" },
  { name: "Bangalore", timezone: "Asia/Kolkata" },
  { name: "Chennai", timezone: "Asia/Kolkata" },
  { name: "Hyderabad", timezone: "Asia/Kolkata" },
  { name: "Pune", timezone: "Asia/Kolkata" },
  { name: "Kolkata", timezone: "Asia/Kolkata" },
  { name: "Karachi", timezone: "Asia/Karachi" },
  { name: "Lahore", timezone: "Asia/Karachi" },
  { name: "Islamabad", timezone: "Asia/Karachi" },
  { name: "Dhaka", timezone: "Asia/Dhaka" },
  { name: "Colombo", timezone: "Asia/Colombo" },
  { name: "Kathmandu", timezone: "Asia/Kathmandu" },
  { name: "Kabul", timezone: "Asia/Kabul" },
  { name: "Tehran", timezone: "Asia/Tehran" },
  { name: "Baghdad", timezone: "Asia/Baghdad" },
  { name: "Kuwait City", timezone: "Asia/Kuwait" },
  { name: "Riyadh", timezone: "Asia/Riyadh" },
  { name: "Doha", timezone: "Asia/Qatar" },
  { name: "Abu Dhabi", timezone: "Asia/Dubai" },
  { name: "Muscat", timezone: "Asia/Muscat" },
  { name: "Baku", timezone: "Asia/Baku" },
  { name: "Tashkent", timezone: "Asia/Tashkent" },
  { name: "Almaty", timezone: "Asia/Almaty" },
  { name: "Ulaanbaatar", timezone: "Asia/Ulaanbaatar" },
  { name: "Pyongyang", timezone: "Asia/Pyongyang" },
  { name: "Osaka", timezone: "Asia/Tokyo" },
  { name: "Kyoto", timezone: "Asia/Tokyo" },
  { name: "Yokohama", timezone: "Asia/Tokyo" },
  
  // Africa
  { name: "Cairo", timezone: "Africa/Cairo" },
  { name: "Lagos", timezone: "Africa/Lagos" },
  { name: "Nairobi", timezone: "Africa/Nairobi" },
  { name: "Johannesburg", timezone: "Africa/Johannesburg" },
  { name: "Cape Town", timezone: "Africa/Johannesburg" },
  { name: "Casablanca", timezone: "Africa/Casablanca" },
  { name: "Tunis", timezone: "Africa/Tunis" },
  { name: "Algiers", timezone: "Africa/Algiers" },
  { name: "Addis Ababa", timezone: "Africa/Addis_Ababa" },
  { name: "Khartoum", timezone: "Africa/Khartoum" },
  { name: "Kampala", timezone: "Africa/Kampala" },
  { name: "Dar es Salaam", timezone: "Africa/Dar_es_Salaam" },
  { name: "Kinshasa", timezone: "Africa/Kinshasa" },
  { name: "Luanda", timezone: "Africa/Luanda" },
  { name: "Accra", timezone: "Africa/Accra" },
  { name: "Abidjan", timezone: "Africa/Abidjan" },
  { name: "Dakar", timezone: "Africa/Dakar" },
  
  // Oceania
  { name: "Melbourne", timezone: "Australia/Melbourne" },
  { name: "Brisbane", timezone: "Australia/Brisbane" },
  { name: "Perth", timezone: "Australia/Perth" },
  { name: "Adelaide", timezone: "Australia/Adelaide" },
  { name: "Auckland", timezone: "Pacific/Auckland" },
  { name: "Wellington", timezone: "Pacific/Auckland" },
  { name: "Christchurch", timezone: "Pacific/Auckland" },
  { name: "Suva", timezone: "Pacific/Fiji" },
  { name: "Port Moresby", timezone: "Pacific/Port_Moresby" },
  { name: "Honolulu", timezone: "Pacific/Honolulu" },
];

export default function WorldClocks() {
  const [clocks, setClocks] = useState<WorldClock[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isAddingClock, setIsAddingClock] = useState(false);

  // Filter cities based on search term with enhanced search
  const filteredCities = worldCities.filter(city => {
    const searchLower = searchTerm.toLowerCase();
    return city.name.toLowerCase().includes(searchLower) ||
           city.timezone.toLowerCase().includes(searchLower);
  }).slice(0, 10); // Limit to 10 results for performance

  // Update times using World Time API and local formatting
  useEffect(() => {
    const updateTimes = async () => {
      const updatedClocks = await Promise.all(
        clocks.map(async (clock) => {
          try {
            // Use World Time API for accurate timezone data
            const response = await fetch(`https://worldtimeapi.org/api/timezone/${clock.timezone}`);
            if (response.ok) {
              const data = await response.json();
              const date = new Date(data.datetime);
              
              return {
                ...clock,
                time: new Intl.DateTimeFormat('en-US', {
                  timeZone: clock.timezone,
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                }).format(date),
                date: new Intl.DateTimeFormat('en-US', {
                  timeZone: clock.timezone,
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                }).format(date),
              };
            }
          } catch (error) {
            console.warn(`Failed to fetch time for ${clock.city}:`, error);
          }
          
          // Fallback to local time calculation
          return {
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
          };
        })
      );
      
      setClocks(updatedClocks);
    };

    // Initial update
    if (clocks.length > 0) {
      updateTimes();
    }

    // Update every 30 seconds (to avoid too many API calls)
    const interval = setInterval(() => {
      if (clocks.length > 0) {
        updateTimes();
      }
    }, 30000);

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