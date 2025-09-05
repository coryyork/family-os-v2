import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Clock, Plus, X, Globe, Search, Sun, Cloud, CloudRain, CloudSnow, Zap, Wind, MapPin, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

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

const getSkylineGradient = (city: string, isBusinessHours: boolean) => {
  // DayZero brand-aligned gradients using black, gray, and white tones
  const cityColors = {
    'New York': isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-900 via-black to-gray-800',
    'Tokyo': isBusinessHours ? 'from-gray-500 via-gray-600 to-gray-700' : 'from-gray-800 via-gray-900 to-black',
    'London': isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-900 via-black to-gray-800',
    'Paris': isBusinessHours ? 'from-gray-500 via-gray-600 to-gray-700' : 'from-gray-800 via-gray-900 to-black',
    'Sydney': isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-800 via-gray-900 to-black',
    'San Francisco': isBusinessHours ? 'from-gray-500 via-gray-600 to-gray-700' : 'from-gray-900 via-black to-gray-800',
    'Los Angeles': isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-800 via-gray-900 to-black',
    'Chicago': isBusinessHours ? 'from-gray-500 via-gray-600 to-gray-700' : 'from-gray-900 via-black to-gray-800',
    'Miami': isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-800 via-gray-900 to-black',
    'Dubai': isBusinessHours ? 'from-gray-500 via-gray-600 to-gray-700' : 'from-gray-800 via-gray-900 to-black',
  };
  
  return cityColors[city as keyof typeof cityColors] || (isBusinessHours ? 'from-gray-600 via-gray-700 to-gray-800' : 'from-gray-900 via-black to-gray-800');
};

export default function WorldClocks() {
  const [clocks, setClocks] = useState<WorldClock[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isAddingClock, setIsAddingClock] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Load clocks from localStorage on component mount
  useEffect(() => {
    const savedClocks = localStorage.getItem('worldClocks');
    if (savedClocks) {
      try {
        setClocks(JSON.parse(savedClocks));
      } catch (error) {
        console.warn('Failed to load saved clocks:', error);
      }
    }
  }, []);

  // Save clocks to localStorage whenever clocks change
  useEffect(() => {
    if (clocks.length > 0) {
      localStorage.setItem('worldClocks', JSON.stringify(clocks));
    }
  }, [clocks]);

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

  // Update times and weather data
  useEffect(() => {
    const updateClocksData = async () => {
      const updatedClocks = await Promise.all(
        clocks.map(async (clock) => {
          try {
            // Update time using World Time API
            const timeResponse = await fetch(`https://worldtimeapi.org/api/timezone/${clock.timezone}`);
            let timeData = null;
            if (timeResponse.ok) {
              timeData = await timeResponse.json();
            }
            
            const date = timeData ? new Date(timeData.datetime) : new Date();
            
            // Get weather data if we have coordinates
            const weather = await fetchWeatherData(clock.latitude, clock.longitude);
            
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
              weather: weather || undefined,
              isBusinessHours: isBusinessHours(clock.timezone),
            };
          } catch (error) {
            console.warn(`Failed to update data for ${clock.city}:`, error);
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
              isBusinessHours: isBusinessHours(clock.timezone),
            };
          }
        })
      );
      
      setClocks(updatedClocks);
    };

    if (clocks.length > 0) {
      updateClocksData();
    }

    // Update every 60 seconds
    const interval = setInterval(() => {
      if (clocks.length > 0) {
        updateClocksData();
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [clocks.length]);

  const addClock = async (city: CityOption) => {
    if (clocks.some(clock => clock.timezone === city.timezone && clock.city === city.name)) {
      setSearchTerm("");
      setShowSuggestions(false);
      setIsAddingClock(false);
      return;
    }

    setIsLoading(true);
    
    try {
      const weather = await fetchWeatherData(city.latitude, city.longitude);
      
      const newClock: WorldClock = {
        id: Date.now().toString(),
        city: city.name,
        timezone: city.timezone,
        latitude: city.latitude,
        longitude: city.longitude,
        time: new Intl.DateTimeFormat('en-US', {
          timeZone: city.timezone,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(new Date()),
        date: new Intl.DateTimeFormat('en-US', {
          timeZone: city.timezone,
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(new Date()),
        weather: weather || undefined,
        isBusinessHours: isBusinessHours(city.timezone),
      };

      setClocks(prev => [...prev, newClock]);
    } catch (error) {
      console.error('Failed to add clock:', error);
    } finally {
      setIsLoading(false);
      setSearchTerm("");
      setShowSuggestions(false);
      setIsAddingClock(false);
    }
  };

  const removeClock = (id: string) => {
    setClocks(prev => {
      const updatedClocks = prev.filter(clock => clock.id !== id);
      if (updatedClocks.length === 0) {
        localStorage.removeItem('worldClocks');
      }
      return updatedClocks;
    });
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-2xl font-bold bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent">
          World Clocks
        </h3>
        {!isAddingClock && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAddingClock(true)}
            className="border-gray-500/30 hover:border-gray-400 hover:bg-gray-500/10 transition-all duration-300"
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
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              placeholder="Search for any city worldwide..."
              className="pl-10 mb-2 border-gray-500/30 focus:border-gray-400 bg-black/50 backdrop-blur-sm"
              data-testid="input-city-search"
              disabled={isLoading}
            />
          </div>
          
          {showSuggestions && (
            <div className="absolute top-full left-0 right-0 bg-black/95 backdrop-blur-sm border border-gray-500/30 rounded-md shadow-2xl z-10 max-h-64 overflow-y-auto">
              {filteredCities.length > 0 ? (
                filteredCities.map((city) => {
                  const isAlreadyAdded = clocks.some(clock => clock.timezone === city.timezone && clock.city === city.name);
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

      {/* Compact World clocks grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {clocks.map((clock) => (
          <Card 
            key={clock.id} 
            className={cn(
              "relative overflow-hidden border-0 transition-all duration-500 hover:scale-105 hover:shadow-2xl group",
              clock.isBusinessHours ? "shadow-green-400/20" : "shadow-gray-400/20"
            )}
            data-testid={`card-world-clock-${clock.id}`}
          >
            {/* Animated background gradient */}
            <div className={cn(
              "absolute inset-0 bg-gradient-to-br opacity-90 transition-all duration-700",
              getSkylineGradient(clock.city, clock.isBusinessHours || false)
            )} />
            
            {/* Enhanced Skyline silhouette effect */}
            <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 h-10">
              <div className="flex items-end h-full space-x-px px-2">
                {[...Array(12)].map((_, i) => {
                  const height = 15 + Math.sin(i * 0.8) * 10 + Math.random() * 8;
                  return (
                    <div
                      key={i}
                      className="bg-black/70 border-r border-gray-600/30"
                      style={{
                        height: `${height}px`,
                        width: `${4 + Math.random() * 3}px`,
                      }}
                    >
                      {/* Building windows */}
                      {height > 20 && (
                        <div className="flex flex-col gap-1 p-0.5">
                          {[...Array(Math.floor(height / 8))].map((_, j) => (
                            <div
                              key={j}
                              className={`w-0.5 h-0.5 ${Math.random() > 0.7 ? 'bg-yellow-400/60' : 'bg-white/20'}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Business hours indicator */}
            {clock.isBusinessHours && (
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-green-500/20 backdrop-blur-sm rounded-full px-2 py-1 border border-green-400/30">
                <Building2 className="h-3 w-3 text-green-400" />
                <span className="text-xs text-green-300 font-medium">Open</span>
              </div>
            )}

            <CardContent className="relative p-4 h-32 flex flex-col justify-between">
              {/* Header with city name and remove button */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-gray-300" />
                  <p className="text-white font-bold text-sm tracking-wide">{clock.city}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeClock(clock.id)}
                  className="h-7 w-7 p-0 hover:bg-red-500/20 hover:text-red-300 transition-all duration-300 opacity-0 group-hover:opacity-100"
                  data-testid={`button-remove-clock-${clock.id}`}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>

              {/* Time display */}
              <div className="text-center">
                <p className="text-lg font-bold text-white font-mono tracking-wider drop-shadow-lg" data-testid={`text-clock-time-${clock.id}`}>
                  {clock.time}
                </p>
                <p className="text-gray-200 text-xs font-medium" data-testid={`text-clock-date-${clock.id}`}>
                  {clock.date}
                </p>
              </div>

              {/* Weather information */}
              {clock.weather && (
                <div className="flex items-center justify-center bg-white/10 backdrop-blur-sm rounded px-2 py-1 border border-white/20">
                  <div className="flex items-center gap-1">
                    <div className="scale-75">{clock.weather.icon}</div>
                    <span className="text-white font-bold text-xs">
                      {clock.weather.temperature}°C
                    </span>
                  </div>
                </div>
              )}

              {/* Floating orbs animation */}
              <div className="absolute top-2 left-2 w-1 h-1 bg-gray-400/60 rounded-full animate-pulse" />
              <div className="absolute top-3 right-3 w-0.5 h-0.5 bg-gray-500/60 rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
            </CardContent>
          </Card>
        ))}

        {/* Enhanced empty state */}
        {clocks.length === 0 && !isAddingClock && (
          <Card className="col-span-full border-0 bg-gradient-to-br from-gray-900 to-black relative overflow-hidden" data-testid="card-empty-world-clocks">
            <div className="absolute inset-0 bg-gradient-to-br from-gray-600/10 to-gray-800/10" />
            <CardContent className="p-12 relative">
              <div className="text-center text-gray-300">
                <div className="relative mb-6">
                  <Clock className="h-16 w-16 mx-auto opacity-50" />
                  <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-20 h-20 border-2 border-gray-400/30 rounded-full animate-ping" />
                </div>
                <p className="text-xl font-bold mb-2 bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
                  No world clocks added
                </p>
                <p className="text-sm opacity-75">
                  Click "Add Clock" to start tracking time in different cities around the world with live weather data.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}