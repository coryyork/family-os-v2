import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Clock, Plus, X, Globe, Search, Sun, Cloud, CloudRain, CloudSnow, Zap, Wind, MapPin, Building2, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { UserWorldClock, InsertUserWorldClock } from "@shared/schema";

interface WorldClock {
  id: string;
  city: string;
  timezone: string;
  time: string;
  date: string;
  latitude: number;
  longitude: number;
  weather?: {
    temperature: number;
    condition: string;
    humidity: number;
    windSpeed: number;
    icon: React.ReactNode;
  };
  isBusinessHours?: boolean;
}

interface CityOption {
  name: string;
  timezone: string;
  country: string;
  uniqueKey: string;
  latitude: number;
  longitude: number;
}

// Comprehensive city database with coordinates for weather data
const worldCities: CityOption[] = [
  // Major cities and capitals
  { name: "New York", timezone: "America/New_York", country: "USA", uniqueKey: "new-york-usa", latitude: 40.7128, longitude: -74.0060 },
  { name: "London", timezone: "Europe/London", country: "UK", uniqueKey: "london-uk", latitude: 51.5074, longitude: -0.1278 },
  { name: "Tokyo", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "tokyo-japan", latitude: 35.6762, longitude: 139.6503 },
  { name: "Paris", timezone: "Europe/Paris", country: "France", uniqueKey: "paris-france", latitude: 48.8566, longitude: 2.3522 },
  { name: "Sydney", timezone: "Australia/Sydney", country: "Australia", uniqueKey: "sydney-australia", latitude: -33.8688, longitude: 151.2093 },
  { name: "Dubai", timezone: "Asia/Dubai", country: "UAE", uniqueKey: "dubai-uae", latitude: 25.2048, longitude: 55.2708 },
  { name: "Singapore", timezone: "Asia/Singapore", country: "Singapore", uniqueKey: "singapore-singapore", latitude: 1.3521, longitude: 103.8198 },
  { name: "Los Angeles", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "los-angeles-usa", latitude: 34.0522, longitude: -118.2437 },
  { name: "Mumbai", timezone: "Asia/Kolkata", country: "India", uniqueKey: "mumbai-india", latitude: 19.0760, longitude: 72.8777 },
  { name: "Berlin", timezone: "Europe/Berlin", country: "Germany", uniqueKey: "berlin-germany", latitude: 52.5200, longitude: 13.4050 },
  { name: "Hong Kong", timezone: "Asia/Hong_Kong", country: "Hong Kong", uniqueKey: "hong-kong-hk", latitude: 22.3193, longitude: 114.1694 },
  { name: "Toronto", timezone: "America/Toronto", country: "Canada", uniqueKey: "toronto-canada", latitude: 43.6532, longitude: -79.3832 },
  { name: "Moscow", timezone: "Europe/Moscow", country: "Russia", uniqueKey: "moscow-russia", latitude: 55.7558, longitude: 37.6176 },
  { name: "Beijing", timezone: "Asia/Shanghai", country: "China", uniqueKey: "beijing-china", latitude: 39.9042, longitude: 116.4074 },
  { name: "São Paulo", timezone: "America/Sao_Paulo", country: "Brazil", uniqueKey: "sao-paulo-brazil", latitude: -23.5558, longitude: -46.6396 },
  
  // US Cities - West Coast
  { name: "San Diego", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "san-diego-usa", latitude: 32.7157, longitude: -117.1611 },
  { name: "San Francisco", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "san-francisco-usa", latitude: 37.7749, longitude: -122.4194 },
  { name: "Seattle", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "seattle-usa", latitude: 47.6062, longitude: -122.3321 },
  { name: "Portland", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "portland-or-usa", latitude: 45.5152, longitude: -122.6784 },
  { name: "Las Vegas", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "las-vegas-usa", latitude: 36.1699, longitude: -115.1398 },
  
  // US Cities - Mountain Time
  { name: "Denver", timezone: "America/Denver", country: "USA", uniqueKey: "denver-usa", latitude: 39.7392, longitude: -104.9903 },
  { name: "Phoenix", timezone: "America/Phoenix", country: "USA", uniqueKey: "phoenix-usa", latitude: 33.4484, longitude: -112.0740 },
  { name: "Salt Lake City", timezone: "America/Denver", country: "USA", uniqueKey: "salt-lake-city-usa", latitude: 40.7608, longitude: -111.8910 },
  
  // US Cities - Central Time
  { name: "Chicago", timezone: "America/Chicago", country: "USA", uniqueKey: "chicago-usa", latitude: 41.8781, longitude: -87.6298 },
  { name: "Houston", timezone: "America/Chicago", country: "USA", uniqueKey: "houston-usa", latitude: 29.7604, longitude: -95.3698 },
  { name: "Dallas", timezone: "America/Chicago", country: "USA", uniqueKey: "dallas-usa", latitude: 32.7767, longitude: -96.7970 },
  { name: "Austin", timezone: "America/Chicago", country: "USA", uniqueKey: "austin-usa", latitude: 30.2672, longitude: -97.7431 },
  { name: "Little Rock", timezone: "America/Chicago", country: "USA", uniqueKey: "little-rock-usa", latitude: 34.7465, longitude: -92.2896 },
  { name: "Nashville", timezone: "America/Chicago", country: "USA", uniqueKey: "nashville-usa", latitude: 36.1627, longitude: -86.7816 },
  { name: "New Orleans", timezone: "America/Chicago", country: "USA", uniqueKey: "new-orleans-usa", latitude: 29.9511, longitude: -90.0715 },
  
  // US Cities - Eastern Time
  { name: "Miami", timezone: "America/New_York", country: "USA", uniqueKey: "miami-usa", latitude: 25.7617, longitude: -80.1918 },
  { name: "Boston", timezone: "America/New_York", country: "USA", uniqueKey: "boston-usa", latitude: 42.3601, longitude: -71.0589 },
  { name: "Atlanta", timezone: "America/New_York", country: "USA", uniqueKey: "atlanta-usa", latitude: 33.7490, longitude: -84.3880 },
  { name: "Philadelphia", timezone: "America/New_York", country: "USA", uniqueKey: "philadelphia-usa", latitude: 39.9526, longitude: -75.1652 },
  { name: "Washington DC", timezone: "America/New_York", country: "USA", uniqueKey: "washington-dc-usa", latitude: 38.9072, longitude: -77.0369 },
  
  // Canada
  { name: "Vancouver", timezone: "America/Vancouver", country: "Canada", uniqueKey: "vancouver-canada", latitude: 49.2827, longitude: -123.1207 },
  { name: "Montreal", timezone: "America/Montreal", country: "Canada", uniqueKey: "montreal-canada", latitude: 45.5017, longitude: -73.5673 },
  { name: "Calgary", timezone: "America/Edmonton", country: "Canada", uniqueKey: "calgary-canada", latitude: 51.0447, longitude: -114.0719 },
  { name: "Winnipeg", timezone: "America/Winnipeg", country: "Canada", uniqueKey: "winnipeg-canada", latitude: 49.8951, longitude: -97.1384 },
  { name: "Ottawa", timezone: "America/Toronto", country: "Canada", uniqueKey: "ottawa-canada", latitude: 45.4215, longitude: -75.6972 },
  { name: "Edmonton", timezone: "America/Edmonton", country: "Canada", uniqueKey: "edmonton-canada", latitude: 53.5461, longitude: -113.4938 },
  { name: "Quebec City", timezone: "America/Toronto", country: "Canada", uniqueKey: "quebec-city-canada", latitude: 46.8139, longitude: -71.2080 },
  { name: "Halifax", timezone: "America/Halifax", country: "Canada", uniqueKey: "halifax-canada", latitude: 44.6488, longitude: -63.5752 },
  { name: "Victoria", timezone: "America/Vancouver", country: "Canada", uniqueKey: "victoria-canada", latitude: 48.4284, longitude: -123.3656 },
  
  // Europe
  { name: "Madrid", timezone: "Europe/Madrid", country: "Spain", uniqueKey: "madrid-spain", latitude: 40.4168, longitude: -3.7038 },
  { name: "Rome", timezone: "Europe/Rome", country: "Italy", uniqueKey: "rome-italy", latitude: 41.9028, longitude: 12.4964 },
  { name: "Amsterdam", timezone: "Europe/Amsterdam", country: "Netherlands", uniqueKey: "amsterdam-netherlands", latitude: 52.3676, longitude: 4.9041 },
  { name: "Stockholm", timezone: "Europe/Stockholm", country: "Sweden", uniqueKey: "stockholm-sweden", latitude: 59.3293, longitude: 18.0686 },
  
  // Asia
  { name: "Shanghai", timezone: "Asia/Shanghai", country: "China", uniqueKey: "shanghai-china", latitude: 31.2304, longitude: 121.4737 },
  { name: "Seoul", timezone: "Asia/Seoul", country: "South Korea", uniqueKey: "seoul-south-korea", latitude: 37.5665, longitude: 126.9780 },
  { name: "Bangkok", timezone: "Asia/Bangkok", country: "Thailand", uniqueKey: "bangkok-thailand", latitude: 13.7563, longitude: 100.5018 },
  { name: "Delhi", timezone: "Asia/Kolkata", country: "India", uniqueKey: "delhi-india", latitude: 28.6139, longitude: 77.2090 },
  
  // Oceania
  { name: "Melbourne", timezone: "Australia/Melbourne", country: "Australia", uniqueKey: "melbourne-australia", latitude: -37.8136, longitude: 144.9631 },
  { name: "Auckland", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "auckland-new-zealand", latitude: -36.8485, longitude: 174.7633 },
];

const getWeatherIcon = (condition: string, temperature: number) => {
  const temp = Math.round(temperature);
  
  if (condition.includes('rain') || condition.includes('drizzle')) {
    return <CloudRain className="h-5 w-5 text-blue-400" />;
  } else if (condition.includes('snow') || condition.includes('sleet')) {
    return <CloudSnow className="h-5 w-5 text-blue-200" />;
  } else if (condition.includes('cloud') || condition.includes('overcast')) {
    return <Cloud className="h-5 w-5 text-gray-400" />;
  } else if (condition.includes('thunder') || condition.includes('storm')) {
    return <Zap className="h-5 w-5 text-yellow-400" />;
  } else {
    return <Sun className="h-5 w-5 text-yellow-400" />;
  }
};

// Clean weather condition styling helper
const getWeatherStyling = (condition: string) => {
  switch (condition) {
    case 'clear':
      return 'from-yellow-400/20 to-orange-400/20';
    case 'cloudy':
      return 'from-gray-400/20 to-gray-600/20';
    case 'rain':
      return 'from-blue-400/20 to-blue-600/20';
    case 'snow':
      return 'from-blue-200/20 to-white/20';
    case 'thunderstorm':
      return 'from-purple-400/20 to-gray-700/20';
    default:
      return 'from-white/5 to-transparent';
  }
};

export default function WorldClocks() {
  const [searchTerm, setSearchTerm] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isAddingClock, setIsAddingClock] = useState(false);
  const [clocksWithTimeAndWeather, setClocksWithTimeAndWeather] = useState<WorldClock[]>([]);
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('worldClocks_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  
  const queryClient = useQueryClient();

  useEffect(() => {
    localStorage.setItem('worldClocks_expanded', String(isExpanded));
  }, [isExpanded]);

  // Fetch world clocks from database
  const { data: dbClocks = [], isLoading } = useQuery<UserWorldClock[]>({
    queryKey: ["/api/world-clocks"],
  });

  // Create stable reference for dbClocks to prevent infinite loops
  const dbClocksStr = useMemo(() => JSON.stringify(dbClocks), [dbClocks]);

  // Convert database clocks to display format and add real-time data
  useEffect(() => {
    if (dbClocks.length === 0) {
      setClocksWithTimeAndWeather([]);
      return;
    }

    const updateClocksWithTimeAndWeather = async () => {
      const clocksWithData = await Promise.all(
        dbClocks.map(async (dbClock) => {
          const weather = await fetchWeatherData(parseFloat(dbClock.latitude), parseFloat(dbClock.longitude));
          
          return {
            id: dbClock.id,
            city: dbClock.city,
            timezone: dbClock.timezone,
            latitude: parseFloat(dbClock.latitude),
            longitude: parseFloat(dbClock.longitude),
            time: new Intl.DateTimeFormat('en-US', {
              timeZone: dbClock.timezone,
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            }).format(new Date()),
            date: new Intl.DateTimeFormat('en-US', {
              timeZone: dbClock.timezone,
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            }).format(new Date()),
            weather: weather || undefined,
            isBusinessHours: isBusinessHours(dbClock.timezone),
          } as WorldClock;
        })
      );
      
      setClocksWithTimeAndWeather(clocksWithData);
    };

    updateClocksWithTimeAndWeather();
  }, [dbClocksStr]); // Use stable string reference instead of array

  // Create world clock mutation
  const createClockMutation = useMutation({
    mutationFn: async (clockData: InsertUserWorldClock) => {
      const res = await apiRequest("POST", "/api/world-clocks", clockData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/world-clocks"] });
    },
  });

  // Delete world clock mutation
  const deleteClockMutation = useMutation({
    mutationFn: async (clockId: string) => {
      await apiRequest("DELETE", `/api/world-clocks/${clockId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/world-clocks"] });
    },
  });

  // Filter cities based on search term
  const filteredCities = worldCities.filter(city => {
    const searchLower = searchTerm.toLowerCase();
    return city.name.toLowerCase().includes(searchLower) ||
           city.country.toLowerCase().includes(searchLower) ||
           city.timezone.toLowerCase().includes(searchLower) ||
           city.name.toLowerCase().startsWith(searchLower);
  }).sort((a, b) => {
    const searchLower = searchTerm.toLowerCase();
    const aStartsWith = a.name.toLowerCase().startsWith(searchLower);
    const bStartsWith = b.name.toLowerCase().startsWith(searchLower);
    if (aStartsWith && !bStartsWith) return -1;
    if (!aStartsWith && bStartsWith) return 1;
    return a.name.localeCompare(b.name);
  }).slice(0, 15);

  // Check if current time is business hours (9 AM - 5 PM local time)
  const isBusinessHours = (timezone: string): boolean => {
    const now = new Date();
    const localTime = new Date(now.toLocaleString("en-US", { timeZone: timezone }));
    const hour = localTime.getHours();
    return hour >= 9 && hour < 17; // 9 AM to 5 PM
  };

  // Fetch weather data from Open-Meteo API (free, no key required)
  const fetchWeatherData = async (latitude: number, longitude: number) => {
    try {
      const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`
      );
      
      if (response.ok) {
        const data = await response.json();
        const current = data.current;
        
        // Weather code mapping (simplified)
        const getWeatherCondition = (code: number) => {
          if (code <= 3) return 'clear';
          if (code <= 48) return 'cloudy';
          if (code <= 67) return 'rain';
          if (code <= 77) return 'snow';
          if (code <= 82) return 'rain';
          if (code <= 86) return 'snow';
          return 'thunderstorm';
        };
        
        const condition = getWeatherCondition(current.weather_code);
        
        return {
          temperature: Math.round(current.temperature_2m),
          condition,
          humidity: Math.round(current.relative_humidity_2m),
          windSpeed: Math.round(current.wind_speed_10m),
          icon: getWeatherIcon(condition, current.temperature_2m),
        };
      }
    } catch (error) {
      console.warn('Failed to fetch weather data:', error);
    }
    
    return null;
  };

  // Update times only - separate from clocks state changes to avoid conflicts
  useEffect(() => {
    if (clocksWithTimeAndWeather.length === 0) return;

    const updateTimes = () => {
      setClocksWithTimeAndWeather((prevClocks: WorldClock[]) => {
        // Prevent unnecessary updates if no clocks exist
        if (prevClocks.length === 0) return prevClocks;
        
        return prevClocks.map((clock: WorldClock) => ({
          ...clock,
          time: new Intl.DateTimeFormat('en-US', {
            timeZone: clock.timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }).format(new Date()),
          date: new Intl.DateTimeFormat('en-US', {
            timeZone: clock.timezone,
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }).format(new Date()),
          isBusinessHours: isBusinessHours(clock.timezone),
        }));
      });
    };

    // Initial time update
    updateTimes();

    // Update times every minute
    const interval = setInterval(updateTimes, 60000);

    return () => clearInterval(interval);
  }, [clocksWithTimeAndWeather.length]); // Only depend on the number of clocks, not their content

  const addClock = async (city: CityOption) => {
    if (clocksWithTimeAndWeather.some((clock: WorldClock) => clock.timezone === city.timezone && clock.city === city.name)) {
      setSearchTerm("");
      setShowSuggestions(false);
      setIsAddingClock(false);
      return;
    }

    setIsAddingClock(true);
    
    try {
      const newClockData: InsertUserWorldClock = {
        city: city.name,
        timezone: city.timezone,
        latitude: city.latitude.toString(),
        longitude: city.longitude.toString(),
        sortOrder: clocksWithTimeAndWeather.length,
      };

      await createClockMutation.mutateAsync(newClockData);

      setSearchTerm("");
      setShowSuggestions(false);
      setIsAddingClock(false);
    } catch (error) {
      console.error('Failed to add clock:', error);
      setIsAddingClock(false);
    }
  };

  const removeClock = (clockId: string) => {
    deleteClockMutation.mutate(clockId);
  };

  const handleInputFocus = () => {
    setShowSuggestions(true);
    setIsAddingClock(true);
  };

  const handleInputBlur = () => {
    setTimeout(() => {
      setShowSuggestions(false);
      if (!searchTerm) {
        setIsAddingClock(false);
      }
    }, 200);
  };

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="py-3 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <CollapsibleTrigger asChild>
              <button 
                className="flex items-center justify-between flex-1 gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md"
                data-testid="toggle-world-clocks"
              >
                <CardTitle className="text-base sm:text-lg font-bold text-black dark:text-white flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  World Clocks
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
            {!isAddingClock && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsAddingClock(true)}
                className="border-gray-500/30 hover:border-gray-400 hover:bg-gray-500/10 transition-all duration-300 min-h-[44px] flex-shrink-0"
                data-testid="button-add-world-clock"
              >
                <Plus className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Add Clock</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-6">

      {/* Add new clock input */}
      {isAddingClock && (
        <div className="relative">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              placeholder="Search for any city worldwide..."
              className="pl-10 mb-2 border-gray-500/30 focus:border-gray-400 bg-black/50 backdrop-blur-sm text-white placeholder:text-gray-300"
              data-testid="input-city-search"
              disabled={isLoading}
            />
          </div>
          
          {showSuggestions && (
            <div className="absolute top-full left-0 right-0 bg-black/95 backdrop-blur-sm border border-gray-500/30 rounded-md shadow-2xl z-10 max-h-64 overflow-y-auto">
              {filteredCities.length > 0 ? (
                filteredCities.map((city) => {
                  const isAlreadyAdded = clocksWithTimeAndWeather.some((clock: WorldClock) => clock.timezone === city.timezone && clock.city === city.name);
                  return (
                    <button
                      key={city.uniqueKey}
                      onClick={() => !isAlreadyAdded && addClock(city)}
                      className={cn(
                        "w-full px-3 py-3 text-left flex items-center gap-3 transition-all duration-200",
                        isAlreadyAdded 
                          ? "opacity-50 cursor-not-allowed" 
                          : "hover:bg-gray-500/20 hover:border-l-4 hover:border-l-gray-400"
                      )}
                      data-testid={`option-city-${city.uniqueKey}`}
                      disabled={isAlreadyAdded || isLoading}
                    >
                      <Globe className="h-4 w-4 text-gray-400" />
                      <div className="flex-1">
                        <span className="font-medium text-white">{city.name}</span>
                        <div className="text-xs text-gray-300">
                          {city.country} • {city.timezone}
                        </div>
                      </div>
                      {isAlreadyAdded && (
                        <span className="text-xs text-gray-400">Added</span>
                      )}
                    </button>
                  );
                })
              ) : searchTerm.length > 2 ? (
                <div className="px-3 py-6 text-center text-gray-300">
                  <Globe className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No cities found for "{searchTerm}"</p>
                  <p className="text-xs mt-1 opacity-75">Try searching for major cities or capitals</p>
                </div>
              ) : (
                <div className="px-3 py-6 text-center text-gray-300">
                  <Search className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Type to search for cities</p>
                  <p className="text-xs mt-1 opacity-75">Search by city name, country, or timezone</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Horizontal World clocks scroll */}
      <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide overscroll-x-contain touch-pan-x" style={{ WebkitOverflowScrolling: 'touch' }}>
        {clocksWithTimeAndWeather.map((clock) => (
          <Card 
            key={clock.id} 
            className="flex-shrink-0 w-56 sm:w-64 bg-white dark:bg-black border border-gray-300 dark:border-gray-700/50 rounded-lg transition-all duration-200 hover:bg-gray-50 dark:hover:bg-black group shadow-sm"
            data-testid={`card-world-clock-${clock.id}`}
          >

            <CardContent className="p-4 relative">
              {/* Header with city name and close button */}
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-purple-600 dark:text-purple-400 font-semibold text-lg">{clock.city}</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeClock(clock.id)}
                  className="h-6 w-6 p-0 hover:bg-gray-200 dark:hover:bg-gray-700/50 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                  data-testid={`button-remove-clock-${clock.id}`}
                >
                  <X className="h-3 w-3 text-gray-500 dark:text-gray-400" />
                </Button>
              </div>

              {/* Time display */}
              <div className="mb-3">
                <p className="text-3xl font-bold text-gray-900 dark:text-white mb-1" data-testid={`text-clock-time-${clock.id}`}>
                  {clock.time}
                </p>
                <p className="text-gray-600 dark:text-gray-400 text-sm" data-testid={`text-clock-date-${clock.id}`}>
                  {clock.date}
                </p>
              </div>

              {/* Weather Display */}
              {clock.weather && (
                <div className="space-y-3">
                  {/* Temperature and condition */}
                  <div className="flex items-center gap-3">
                    <div className="text-xl">
                      {clock.weather.condition === 'clear' && '☀️'}
                      {clock.weather.condition === 'cloudy' && '☁️'}
                      {clock.weather.condition === 'rain' && '🌧️'}
                      {clock.weather.condition === 'snow' && '❄️'}
                      {clock.weather.condition === 'thunderstorm' && '⛈️'}
                    </div>
                    <div>
                      <span className="text-orange-600 dark:text-orange-400 font-semibold text-lg">
                        {clock.weather.temperature}°C
                      </span>
                      <p className="text-gray-700 dark:text-gray-300 text-sm capitalize">
                        {clock.weather.condition.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                  
                  {/* Weather details */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <div className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                      <span className="text-blue-600 dark:text-blue-400">💧</span>
                      <span>{clock.weather.humidity}%</span>
                    </div>
                    <div className="flex items-center gap-1 text-green-600 dark:text-green-400">
                      <Wind className="h-3 w-3" />
                      <span>{clock.weather.windSpeed} m/s</span>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {/* Empty state */}
        {clocksWithTimeAndWeather.length === 0 && !isAddingClock && (
          <Card className="flex-shrink-0 w-64 bg-white dark:bg-black border border-gray-300 dark:border-gray-700/50 rounded-lg shadow-sm" data-testid="card-empty-world-clocks">
            <CardContent className="p-6 text-center">
              <div className="space-y-3">
                <Clock className="h-12 w-12 mx-auto text-gray-400 dark:text-gray-500" />
                <div>
                  <h3 className="text-gray-900 dark:text-white font-semibold">
                    No world clocks
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">
                    Add cities to track time and weather
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}