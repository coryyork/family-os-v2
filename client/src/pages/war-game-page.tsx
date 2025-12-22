import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Sword, Shield, Users, Map as MapIcon, Trophy, Swords, Crown, Target, Flag, Globe, ChevronRight, Loader2, Info, Star, Zap, ArrowRightCircle } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Helmet } from "react-helmet-async";

interface WarGameSeason {
  id: string;
  companyId: string;
  year: number;
  quarter: number;
  status: "upcoming" | "active" | "completed";
  startDate: string;
  endDate: string;
}

interface PlayerCountry {
  id: string;
  seasonId: string;
  userId: string;
  countryName: string | null;
  troops: number;
  orders: number;
  influence: number;
  troopsEarnedToday: number;
  ordersEarnedToday: number;
  totalTroopsEarned: number;
  totalOrdersSpent: number;
  territoriesConquered: number;
  battlesWon: number;
  battlesLost: number;
}

interface Territory {
  id: string;
  name: string;
  mapX: number;
  mapY: number;
  baseValue: number;
  adjacentTerritoryIds: string[];
  ownerId: string | null;
  ownerName: string | null;
  defenseStrength: number;
}

interface LeaderboardEntry {
  userId: string;
  userName: string;
  countryName: string | null;
  troops: number;
  orders: number;
  influence: number;
  territoriesOwned: number;
  battlesWon: number;
  score: number;
}

interface BattleResult {
  id: string;
  attackerName: string;
  defenderName: string | null;
  territoryName: string;
  attackerTroops: number;
  defenderTroops: number;
  attackerLosses: number;
  defenderLosses: number;
  attackerWon: boolean;
  createdAt: string;
}

interface GameConfig {
  rewards: {
    company: { troops: number; orders: number };
    team: { troops: number; orders: number };
    personal: { troops: number; orders: number };
  };
  dailyCaps: {
    maxProductiveHours: number;
    maxTroopsPerDay: number;
    maxOrdersPerDay: number;
  };
  combat: {
    minTroopsToAttack: number;
  };
}

const TERRITORY_COLORS: Record<string, string> = {};
const PLAYER_COLORS = [
  "#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#8B5CF6", 
  "#EC4899", "#06B6D4", "#84CC16", "#F97316", "#6366F1"
];

function getPlayerColor(index: number): string {
  return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

// Continent colors matching the Risk-style map
const CONTINENT_COLORS: Record<string, string> = {
  "Schataria": "#D4A574",  // Golden/Yellow
  "Glacia": "#C97B84",     // Red/Pink
  "Urza": "#6B8CAE",       // Blue
  "Arillia": "#7FA87F",    // Green
  "Arlas": "#A67C52",      // Brown
  "Algos": "#8B7BB8",      // Purple
};

// Territory to continent mapping (shared with backend config)
const TERRITORY_CONTINENTS: Record<string, string> = {
  "Shalathra": "Schataria", "Northern Schataria": "Schataria", "Azealon": "Schataria", "Travaria": "Schataria",
  "North Valoran": "Schataria", "South Valoran": "Schataria", "Wraithiles": "Schataria", "Terrafen": "Schataria",
  "Kingdom of Sun": "Schataria", "Valdris": "Schataria", "Stormhold": "Schataria", "Goldmere": "Schataria",
  "Brightwood": "Schataria", "Sunspire": "Schataria", "Harrowgate": "Schataria", "Emberfall": "Schataria",
  "Dawnhaven": "Schataria", "Thornwich": "Schataria", "Mistral": "Schataria", "Irondale": "Schataria",
  "Cresthaven": "Schataria", "Willowmere": "Schataria", "Ravencrest": "Schataria", "Shadowfen": "Schataria", "Oakshire": "Schataria",
  
  "White Tundra": "Glacia", "Glice": "Glacia", "Fridigia": "Glacia", "Drakeland": "Glacia", "Azissa": "Glacia",
  "Ssizara": "Glacia", "Shajera": "Glacia", "Frostheim": "Glacia", "Coldreach": "Glacia", "Icewind": "Glacia",
  "Snowpeak": "Glacia", "Winterholt": "Glacia", "Glacierfall": "Glacia", "Blizzardkeep": "Glacia", "Rimeheart": "Glacia",
  "Frostmourne": "Glacia", "Northwatch": "Glacia", "Icecrown": "Glacia", "Permafrost": "Glacia", "Avalanche": "Glacia",
  "Crystalvale": "Glacia", "Tundraheim": "Glacia", "Sleethollow": "Glacia", "Chillfang": "Glacia", "Borealon": "Glacia",
  
  "Uria": "Urza", "Lunador": "Urza", "Veylor": "Urza", "Central Urza": "Urza", "Eastern Urza": "Urza",
  "Solador": "Urza", "Glendara": "Urza", "Starveil": "Urza", "Moonhaven": "Urza", "Twilight": "Urza",
  "Duskhollow": "Urza", "Nightfall": "Urza", "Starfall": "Urza", "Eclipsia": "Urza", "Celestia": "Urza",
  "Nebulith": "Urza", "Astralis": "Urza", "Cosmora": "Urza", "Voidreach": "Urza", "Stellarion": "Urza",
  "Lunafall": "Urza", "Skyreach": "Urza", "Northstar": "Urza", "Horizon": "Urza", "Dawnbreak": "Urza",
  
  "Myridia": "Arillia", "Dreadmarch": "Arillia", "Inghal": "Arillia", "Western Arillia": "Arillia",
  "Southern Arillia": "Arillia", "Druhm": "Arillia", "Aroya": "Arillia", "Azure Kingdom": "Arillia",
  "Verdantia": "Arillia", "Emeraldale": "Arillia", "Fernhollow": "Arillia", "Mosswick": "Arillia",
  "Ivywood": "Arillia", "Leafshade": "Arillia", "Bramblewood": "Arillia", "Vineridge": "Arillia",
  "Thorngate": "Arillia", "Willowdale": "Arillia", "Greenholm": "Arillia", "Sylvana": "Arillia",
  "Groveheart": "Arillia", "Timberland": "Arillia", "Fernwick": "Arillia", "Deeproot": "Arillia", "Canopyreach": "Arillia",
  
  "Northern Arlas": "Arlas", "Hagros": "Arlas", "Arlas Barrens": "Arlas", "Agashar": "Arlas", "Zeish": "Arlas",
  "Southern Arlas": "Arlas", "Dustholm": "Arlas", "Sandriff": "Arlas", "Dunewatch": "Arlas", "Scorchland": "Arlas",
  "Emberstone": "Arlas", "Sunscorch": "Arlas", "Oasisdale": "Arlas", "Drymouth": "Arlas", "Sandstorm": "Arlas",
  "Mirage": "Arlas", "Wasteland": "Arlas", "Ashfall": "Arlas", "Cragmoor": "Arlas", "Thornbarren": "Arlas",
  "Sunhaven": "Arlas", "Ridgefall": "Arlas", "Dustwind": "Arlas", "Barrensgate": "Arlas", "Copperhold": "Arlas",
  
  "Boria": "Algos", "Eastern Algos": "Algos", "Western Algos": "Algos", "Voidheart": "Algos", "Shadowmere": "Algos",
  "Darkhollow": "Algos", "Netherstorm": "Algos", "Grimreach": "Algos", "Duskland": "Algos", "Obsidian": "Algos",
  "Nightmare": "Algos", "Abyssal": "Algos", "Phantom": "Algos", "Wraithland": "Algos", "Spectra": "Algos",
  "Gloomhaven": "Algos", "Torment": "Algos", "Despair": "Algos", "Ashenmoor": "Algos", "Soulrend": "Algos",
  "Hexwood": "Algos", "Cursefall": "Algos", "Blightmoor": "Algos", "Witchwood": "Algos", "Malefic": "Algos",
};

interface TerritoryMapProps {
  territories: Territory[];
  selectedTerritory: Territory | null;
  onSelectTerritory: (territory: Territory) => void;
  playerColorMap: Map<string, string>;
}

function TerritoryMap({ territories, selectedTerritory, onSelectTerritory, playerColorMap }: TerritoryMapProps) {
  const [hoveredTerritory, setHoveredTerritory] = useState<string | null>(null);
  
  const getContinentColor = (territoryName: string): string => {
    const continent = TERRITORY_CONTINENTS[territoryName];
    return continent ? CONTINENT_COLORS[continent] : "#9CA3AF";
  };

  // Get all adjacent territory IDs (checking both directions)
  const getAdjacentIds = (territory: Territory | null) => {
    if (!territory) return [];
    const ids: string[] = [...(territory.adjacentTerritoryIds || [])];
    // Also include territories that list this one as adjacent
    territories.forEach(t => {
      if (t.adjacentTerritoryIds?.includes(territory.id) && !ids.includes(t.id)) {
        ids.push(t.id);
      }
    });
    return ids;
  };

  const selectedAdjacentIds = getAdjacentIds(selectedTerritory);
  const hoveredTerritoryData = territories.find(t => t.id === hoveredTerritory);
  const hoveredAdjacentIds = getAdjacentIds(hoveredTerritoryData || null);

  return (
    <div className="relative w-full rounded-lg overflow-hidden shadow-xl" style={{ aspectRatio: '16/10' }}>
      <div 
        className="absolute inset-0"
        style={{ 
          background: 'linear-gradient(135deg, #d4c4a8 0%, #e8dcc4 25%, #c9b896 50%, #d4c4a8 75%, #c0ad8a 100%)',
        }}
      />
      <div 
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect fill='none' width='100' height='100'/%3E%3Cpath d='M0 50 Q25 45 50 50 Q75 55 100 50' stroke='%23b8a07a' fill='none' opacity='0.3'/%3E%3C/svg%3E")`,
          backgroundSize: '150px 150px'
        }}
      />
      <svg viewBox="0 0 1000 625" className="w-full h-full relative z-10">
        <defs>
          <filter id="territoryGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur"/>
            <feComposite in="SourceGraphic" in2="blur" operator="over"/>
          </filter>
          <filter id="selectedGlow">
            <feGaussianBlur stdDeviation="4" result="blur"/>
            <feFlood floodColor="#FFD700" result="color"/>
            <feComposite in="color" in2="blur" operator="in" result="glow"/>
            <feMerge>
              <feMergeNode in="glow"/>
              <feMergeNode in="glow"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        <rect x="0" y="0" width="1000" height="625" fill="#6b9db8" opacity="0.6"/>
        
        <text x="150" y="50" style={{ fontSize: '14px', fill: '#5c4a3a', fontStyle: 'italic', opacity: 0.6 }}>Sea of Winter</text>
        <text x="500" y="320" style={{ fontSize: '14px', fill: '#5c4a3a', fontStyle: 'italic', opacity: 0.6 }}>Arynn Ocean</text>
        <text x="850" y="150" style={{ fontSize: '12px', fill: '#5c4a3a', fontStyle: 'italic', opacity: 0.6 }}>Sizarian Sea</text>
        <text x="880" y="400" style={{ fontSize: '12px', fill: '#5c4a3a', fontStyle: 'italic', opacity: 0.6 }}>Arilean Sea</text>
        
        {/* Draw all adjacency lines (handling asymmetric adjacency by checking both directions) */}
        {(() => {
          // Build unique edges set to avoid duplicates
          const drawnEdges = new Set<string>();
          const lines: JSX.Element[] = [];
          
          territories.forEach(territory => {
            const x1 = territory.mapX * 10;
            const y1 = territory.mapY * 6.25;
            
            // Check all other territories for adjacency (in either direction)
            territories.forEach(other => {
              if (territory.id === other.id) return;
              
              // Check if adjacent in either direction
              const isAdjacentPair = 
                territory.adjacentTerritoryIds?.includes(other.id) ||
                other.adjacentTerritoryIds?.includes(territory.id);
              
              if (!isAdjacentPair) return;
              
              // Create a deterministic edge key to avoid duplicates
              const edgeKey = [territory.id, other.id].sort().join('-');
              if (drawnEdges.has(edgeKey)) return;
              drawnEdges.add(edgeKey);
              
              const x2 = other.mapX * 10;
              const y2 = other.mapY * 6.25;
              
              const isCrossContinentConnection = 
                TERRITORY_CONTINENTS[territory.name] !== TERRITORY_CONTINENTS[other.name];
              
              const isHighlighted = 
                (selectedTerritory?.id === territory.id && selectedAdjacentIds.includes(other.id)) ||
                (selectedTerritory?.id === other.id && selectedAdjacentIds.includes(territory.id)) ||
                (hoveredTerritory === territory.id && hoveredAdjacentIds.includes(other.id)) ||
                (hoveredTerritory === other.id && hoveredAdjacentIds.includes(territory.id));
              
              lines.push(
                <line
                  key={`conn-${edgeKey}`}
                  x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={isHighlighted ? "#FFD700" : isCrossContinentConnection ? "#5c4a3a" : "#6b5a4a"}
                  strokeWidth={isHighlighted ? 3 : isCrossContinentConnection ? 2 : 1}
                  strokeDasharray={isCrossContinentConnection ? "6,4" : "none"}
                  opacity={isHighlighted ? 1 : 0.4}
                  style={{ transition: 'all 0.2s ease' }}
                />
              );
            });
          });
          
          return lines;
        })()}
        
        {territories.map((territory) => {
          const x = territory.mapX * 10;
          const y = territory.mapY * 6.25;
          const isSelected = selectedTerritory?.id === territory.id;
          const isHovered = hoveredTerritory === territory.id;
          const isAdjacent = selectedAdjacentIds.includes(territory.id) || hoveredAdjacentIds.includes(territory.id);
          const baseColor = territory.ownerId 
            ? playerColorMap.get(territory.ownerId) || "#6B7280"
            : getContinentColor(territory.name);
          
          const size = 28 + (territory.baseValue || 1) * 4;
          const points: string[] = [];
          const numSides = 6 + Math.floor(Math.random() * 3);
          for (let i = 0; i < numSides; i++) {
            const angle = (2 * Math.PI * i) / numSides + (territory.mapX % 10) * 0.1;
            const variance = 0.8 + ((territory.mapY + i) % 5) * 0.08;
            const px = x + size * variance * Math.cos(angle);
            const py = y + size * variance * Math.sin(angle);
            points.push(`${px},${py}`);
          }
          
          return (
            <g 
              key={territory.id}
              filter={isSelected ? "url(#selectedGlow)" : undefined}
              className="cursor-pointer"
              onClick={() => onSelectTerritory(territory)}
              onMouseEnter={() => setHoveredTerritory(territory.id)}
              onMouseLeave={() => setHoveredTerritory(null)}
              data-testid={`territory-${territory.id}`}
            >
              <polygon
                points={points.join(" ")}
                fill={baseColor}
                stroke={isSelected ? "#FFD700" : isAdjacent ? "#FFA500" : "#3d2a1a"}
                strokeWidth={isSelected ? 3 : isAdjacent ? 2.5 : 1.5}
                opacity={isHovered || isAdjacent ? 1 : 0.9}
                style={{ 
                  transition: 'all 0.15s ease',
                  filter: isHovered ? 'brightness(1.15)' : isAdjacent ? 'brightness(1.1)' : 'none'
                }}
              />
              
              {(territory.defenseStrength || 0) > 0 && (
                <>
                  <circle cx={x} cy={y} r="12" fill="#2a1f14" stroke="#d4af37" strokeWidth="1.5"/>
                  <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" 
                    style={{ fontSize: '10px', fill: '#ffd700', fontWeight: 'bold' }}>
                    {territory.defenseStrength}
                  </text>
                </>
              )}
              
              <text x={x} y={y + size * 0.7} textAnchor="middle" dominantBaseline="middle"
                style={{ fontSize: '7px', fill: '#2a1f14', fontWeight: '600' }}>
                {territory.name.length > 12 ? territory.name.slice(0, 10) + ".." : territory.name}
              </text>
            </g>
          );
        })}
        
        <g transform="translate(20, 520)">
          <rect x="0" y="0" width="180" height="95" rx="4" fill="rgba(42, 31, 20, 0.9)" stroke="#8b7355"/>
          <text x="90" y="18" textAnchor="middle" style={{ fontSize: '11px', fill: '#e8dcc4', fontWeight: 'bold' }}>CONTINENTS</text>
          {Object.entries(CONTINENT_COLORS).map(([name, color], i) => (
            <g key={name} transform={`translate(${(i % 2) * 85 + 10}, ${Math.floor(i / 2) * 22 + 30})`}>
              <rect x="0" y="0" width="75" height="18" rx="2" fill={color} stroke="#3d2a1a"/>
              <text x="37" y="12" textAnchor="middle" style={{ fontSize: '8px', fill: '#2a1f14', fontWeight: 'bold' }}>
                {name}
              </text>
            </g>
          ))}
        </g>
        
        <g transform="translate(920, 550)">
          <circle cx="30" cy="30" r="28" fill="none" stroke="#8b7355" strokeWidth="2"/>
          <path d="M30 5 L30 55 M5 30 L55 30" stroke="#8b7355" strokeWidth="1.5"/>
          <text x="30" y="2" textAnchor="middle" style={{ fontSize: '8px', fill: '#5c4a3a' }}>N</text>
          <text x="30" y="64" textAnchor="middle" style={{ fontSize: '8px', fill: '#5c4a3a' }}>S</text>
          <text x="60" y="33" style={{ fontSize: '8px', fill: '#5c4a3a' }}>E</text>
          <text x="2" y="33" style={{ fontSize: '8px', fill: '#5c4a3a' }}>W</text>
        </g>
        
        <text x="500" y="25" textAnchor="middle" style={{ fontSize: '22px', fill: '#3d2a1a', fontWeight: 'bold', fontFamily: 'serif' }}>
          ⚔ WORLD AT WORK ⚔
        </text>
        <text x="500" y="615" textAnchor="middle" style={{ fontSize: '10px', fill: '#5c4a3a', fontStyle: 'italic' }}>
          {territories.length} Territories • 6 Continents • Hover/Select to see connections
        </text>
      </svg>
    </div>
  );
}

export default function WarGamePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedTerritory, setSelectedTerritory] = useState<Territory | null>(null);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [expandDialogOpen, setExpandDialogOpen] = useState(false);
  const [orderType, setOrderType] = useState<"reinforce" | "attack" | "support">("reinforce");
  const [troopsCommitted, setTroopsCommitted] = useState(1);
  const [expandTroops, setExpandTroops] = useState(1);
  const [expandSourceId, setExpandSourceId] = useState<string>("");
  const [targetTerritoryId, setTargetTerritoryId] = useState<string>("");
  const [countryNameDialogOpen, setCountryNameDialogOpen] = useState(false);
  const [newCountryName, setNewCountryName] = useState("");
  
  const { data: teams = [] } = useQuery<any[]>({
    queryKey: ["/api/teams"],
    enabled: !!user,
  });

  const { data: season, isLoading: seasonLoading } = useQuery<WarGameSeason>({
    queryKey: ["/api/war-game/season"],
    enabled: !!user,
  });

  const { data: playerCountry, isLoading: playerLoading } = useQuery<PlayerCountry>({
    queryKey: ["/api/war-game/player"],
    enabled: !!user && !!season,
  });

  const { data: mapData, isLoading: mapLoading } = useQuery<{ territories: Territory[] }>({
    queryKey: ["/api/war-game/map"],
    enabled: !!user && !!season,
  });

  const { data: leaderboard } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/war-game/leaderboard"],
    enabled: !!user && !!season,
  });

  const { data: battles } = useQuery<BattleResult[]>({
    queryKey: ["/api/war-game/battles"],
    enabled: !!user && !!season,
  });

  const { data: gameConfig } = useQuery<GameConfig>({
    queryKey: ["/api/war-game/config"],
    enabled: !!user,
  });

  const claimTerritoryMutation = useMutation({
    mutationFn: async (territoryId: string) => {
      const res = await apiRequest("POST", "/api/war-game/claim-territory", { territoryId });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Territory Claimed!", description: "You have established your home base." });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/map"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/player"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/leaderboard"] });
      setClaimDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Failed to claim", description: error.message, variant: "destructive" });
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: async (data: { orderType: string; sourceTerritoryId?: string; targetTerritoryId?: string; troopsCommitted: number }) => {
      const res = await apiRequest("POST", "/api/war-game/orders", data);
      return res.json();
    },
    onSuccess: (data) => {
      if (data.result?.success) {
        toast({ title: "Order Executed!", description: data.result.message });
      } else {
        const errorMsg = data.result?.message || "Unknown error";
        const helpText = errorMsg.includes("Insufficient orders") 
          ? " Track time on your work goals to earn more orders."
          : errorMsg.includes("Insufficient troops")
          ? " Earn more troops by tracking time on goals."
          : "";
        toast({ title: "Order Failed", description: errorMsg + helpText, variant: "destructive" });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/map"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/player"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/battles"] });
      setOrderDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Order Failed", description: error.message, variant: "destructive" });
    },
  });

  const updateCountryNameMutation = useMutation({
    mutationFn: async (countryName: string) => {
      const res = await apiRequest("PATCH", "/api/war-game/player/name", { countryName });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Country Named!", description: "Your realm has been christened." });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/player"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/leaderboard"] });
      setCountryNameDialogOpen(false);
    },
  });

  const expandTerritoryMutation = useMutation({
    mutationFn: async (data: { sourceTerritoryId: string; targetTerritoryId: string; troopsToTransfer: number }) => {
      const res = await apiRequest("POST", "/api/war-game/expand-territory", data);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Territory Expanded!", description: `You now control ${selectedTerritory?.name}!` });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/map"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/player"] });
      queryClient.invalidateQueries({ queryKey: ["/api/war-game/leaderboard"] });
      setExpandDialogOpen(false);
      setExpandTroops(1);
      setExpandSourceId("");
    },
    onError: (error: any) => {
      toast({ title: "Expansion Failed", description: error.message, variant: "destructive" });
    },
  });

  const myTerritories = mapData?.territories.filter(t => t.ownerId === user?.id) || [];
  const unclaimedTerritories = mapData?.territories.filter(t => !t.ownerId) || [];
  const hasHomeTerritory = myTerritories.length > 0;

  const leaderboardWithColors = leaderboard?.map((entry, index) => ({
    ...entry,
    color: getPlayerColor(index),
  })) || [];

  const playerColorMap = new Map<string, string>();
  leaderboardWithColors.forEach((entry, index) => {
    playerColorMap.set(entry.userId, getPlayerColor(index));
  });

  if (seasonLoading || playerLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar user={user} teams={teams} selectedTeamId="" onTeamChange={() => {}} />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </main>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>World at Work | Day Zero</title>
        <meta name="description" content="Strategic war game where real work earns you troops and orders to conquer territories" />
      </Helmet>
      <div className="flex h-screen bg-background">
        <Sidebar user={user} teams={teams} selectedTeamId="" onTeamChange={() => {}} />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 overflow-auto p-6">
            <div className="max-w-7xl mx-auto space-y-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-bold flex items-center gap-2">
                    <Globe className="h-8 w-8 text-primary" />
                    World at Work
                  </h1>
                  <p className="text-muted-foreground mt-1">
                    Q{season?.quarter} {season?.year} Season • {season?.status === "active" ? "In Progress" : season?.status}
                  </p>
                </div>
                
                <div className="flex items-center gap-4">
                  {!playerCountry?.countryName && (
                    <Button variant="outline" onClick={() => setCountryNameDialogOpen(true)} data-testid="btn-name-country">
                      <Crown className="h-4 w-4 mr-2" />
                      Name Your Country
                    </Button>
                  )}
                  {playerCountry?.countryName && (
                    <Badge variant="secondary" className="text-base py-1 px-3">
                      <Crown className="h-4 w-4 mr-2" />
                      {playerCountry.countryName}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card data-testid="card-troops">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Troops</p>
                        <p className="text-3xl font-bold text-blue-600">{playerCountry?.troops || 0}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          +{playerCountry?.troopsEarnedToday || 0} today
                        </p>
                      </div>
                      <Users className="h-10 w-10 text-blue-500/30" />
                    </div>
                    {gameConfig && (
                      <Progress 
                        value={((playerCountry?.troopsEarnedToday || 0) / gameConfig.dailyCaps.maxTroopsPerDay) * 100} 
                        className="mt-3 h-2"
                      />
                    )}
                  </CardContent>
                </Card>

                <Card data-testid="card-orders">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Orders</p>
                        <p className="text-3xl font-bold text-amber-600">{playerCountry?.orders || 0}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {playerCountry?.totalOrdersSpent || 0} spent total
                        </p>
                      </div>
                      <Zap className="h-10 w-10 text-amber-500/30" />
                    </div>
                  </CardContent>
                </Card>

                <Card data-testid="card-territories">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Territories</p>
                        <p className="text-3xl font-bold text-green-600">{myTerritories.length}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {playerCountry?.territoriesConquered || 0} conquered
                        </p>
                      </div>
                      <Flag className="h-10 w-10 text-green-500/30" />
                    </div>
                  </CardContent>
                </Card>

                <Card data-testid="card-battles">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Battles</p>
                        <p className="text-3xl font-bold">
                          <span className="text-green-600">{playerCountry?.battlesWon || 0}</span>
                          <span className="text-muted-foreground mx-1">/</span>
                          <span className="text-red-600">{playerCountry?.battlesLost || 0}</span>
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">Won / Lost</p>
                      </div>
                      <Swords className="h-10 w-10 text-purple-500/30" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                <TabsList>
                  <TabsTrigger value="overview" data-testid="tab-overview">
                    <MapIcon className="h-4 w-4 mr-2" />
                    World Map
                  </TabsTrigger>
                  <TabsTrigger value="leaderboard" data-testid="tab-leaderboard">
                    <Trophy className="h-4 w-4 mr-2" />
                    Leaderboard
                  </TabsTrigger>
                  <TabsTrigger value="battles" data-testid="tab-battles">
                    <Swords className="h-4 w-4 mr-2" />
                    Battle History
                  </TabsTrigger>
                  <TabsTrigger value="how-to-play" data-testid="tab-how-to-play">
                    <Info className="h-4 w-4 mr-2" />
                    How to Play
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <Card>
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2">
                            <Globe className="h-5 w-5" />
                            World Map
                          </CardTitle>
                          <CardDescription>
                            Click a territory to interact
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <TerritoryMap 
                            territories={mapData?.territories || []}
                            selectedTerritory={selectedTerritory}
                            onSelectTerritory={setSelectedTerritory}
                            playerColorMap={playerColorMap}
                          />
                        </CardContent>
                      </Card>
                    </div>

                    <div className="space-y-4">
                      {selectedTerritory ? (
                        <Card>
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Target className="h-5 w-5" />
                              {selectedTerritory.name}
                            </CardTitle>
                            <CardDescription>
                              {selectedTerritory.ownerId 
                                ? `Controlled by ${selectedTerritory.ownerName || "Unknown"}`
                                : "Unclaimed Territory"}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-sm text-muted-foreground">Defense</p>
                                <p className="text-2xl font-bold">{selectedTerritory.defenseStrength}</p>
                              </div>
                              <div>
                                <p className="text-sm text-muted-foreground">Value</p>
                                <div className="flex items-center gap-1">
                                  {Array.from({ length: selectedTerritory.baseValue }).map((_, i) => (
                                    <Star key={i} className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {!hasHomeTerritory && !selectedTerritory.ownerId && (
                                <Button 
                                  className="w-full" 
                                  onClick={() => setClaimDialogOpen(true)}
                                  data-testid="btn-claim-territory"
                                >
                                  <Flag className="h-4 w-4 mr-2" />
                                  Claim as Home Territory
                                </Button>
                              )}
                              
                              {hasHomeTerritory && !selectedTerritory.ownerId && (() => {
                                // Check adjacency in both directions
                                const adjacentOwnedTerritories = myTerritories.filter(t => 
                                  t.adjacentTerritoryIds?.includes(selectedTerritory.id) ||
                                  selectedTerritory.adjacentTerritoryIds?.includes(t.id)
                                );
                                return adjacentOwnedTerritories.length > 0 ? (
                                  <Button 
                                    className="w-full" 
                                    variant="default"
                                    onClick={() => {
                                      setOrderType("reinforce");
                                      setTargetTerritoryId(selectedTerritory.id);
                                      setExpandDialogOpen(true);
                                    }}
                                    data-testid="btn-expand"
                                  >
                                    <ArrowRightCircle className="h-4 w-4 mr-2" />
                                    Expand (Transfer Troops)
                                  </Button>
                                ) : (
                                  <p className="text-xs text-muted-foreground text-center py-2">
                                    You need an adjacent territory to expand from
                                  </p>
                                );
                              })()}
                              
                              {selectedTerritory.ownerId === user?.id && (
                                <Button 
                                  className="w-full" 
                                  variant="outline"
                                  onClick={() => {
                                    setOrderType("reinforce");
                                    setOrderDialogOpen(true);
                                  }}
                                  data-testid="btn-reinforce"
                                >
                                  <Shield className="h-4 w-4 mr-2" />
                                  Reinforce
                                </Button>
                              )}
                              
                              {selectedTerritory.ownerId && selectedTerritory.ownerId !== user?.id && myTerritories.length > 0 && (
                                (() => {
                                  // Check adjacency in both directions (my territory lists target OR target lists my territory)
                                  const adjacentOwnedTerritories = myTerritories.filter(t => 
                                    t.adjacentTerritoryIds?.includes(selectedTerritory.id) ||
                                    selectedTerritory.adjacentTerritoryIds?.includes(t.id)
                                  );
                                  return adjacentOwnedTerritories.length > 0 ? (
                                    <Button 
                                      className="w-full" 
                                      variant="destructive"
                                      onClick={() => {
                                        setOrderType("attack");
                                        setTargetTerritoryId(selectedTerritory.id);
                                        setOrderDialogOpen(true);
                                      }}
                                      data-testid="btn-attack"
                                    >
                                      <Sword className="h-4 w-4 mr-2" />
                                      Attack
                                    </Button>
                                  ) : (
                                    <p className="text-xs text-muted-foreground text-center py-2">
                                      You need an adjacent territory to attack from
                                    </p>
                                  );
                                })()
                              )}
                            </div>

                            <div>
                              <p className="text-sm font-medium mb-2">Adjacent Territories</p>
                              <div className="flex flex-wrap gap-1">
                                {selectedTerritory.adjacentTerritoryIds?.map(adjId => {
                                  const adj = mapData?.territories.find(t => t.id === adjId);
                                  return adj ? (
                                    <Badge 
                                      key={adjId} 
                                      variant="secondary" 
                                      className="cursor-pointer"
                                      onClick={() => setSelectedTerritory(adj)}
                                    >
                                      {adj.name}
                                    </Badge>
                                  ) : null;
                                })}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ) : (
                        <Card>
                          <CardContent className="pt-6 text-center text-muted-foreground">
                            <MapIcon className="h-12 w-12 mx-auto mb-4 opacity-50" />
                            <p>Select a territory on the map to view details and take actions</p>
                          </CardContent>
                        </Card>
                      )}

                      <Card>
                        <CardHeader>
                          <CardTitle className="text-sm">Your Territories</CardTitle>
                        </CardHeader>
                        <CardContent>
                          {myTerritories.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              You haven't claimed any territories yet. Click an unclaimed territory to claim your home base!
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {myTerritories.map(t => (
                                <div 
                                  key={t.id}
                                  className="flex items-center justify-between p-2 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted"
                                  onClick={() => setSelectedTerritory(t)}
                                >
                                  <span className="font-medium">{t.name}</span>
                                  <Badge variant="secondary">
                                    <Shield className="h-3 w-3 mr-1" />
                                    {t.defenseStrength}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="leaderboard">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Trophy className="h-5 w-5 text-yellow-500" />
                        Season Leaderboard
                      </CardTitle>
                      <CardDescription>
                        Rankings based on territories, battles, and resources earned
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">Rank</TableHead>
                            <TableHead>Player</TableHead>
                            <TableHead>Country</TableHead>
                            <TableHead className="text-right">Territories</TableHead>
                            <TableHead className="text-right">Battles Won</TableHead>
                            <TableHead className="text-right">Score</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {leaderboardWithColors.map((entry, index) => (
                            <TableRow 
                              key={entry.userId}
                              className={entry.userId === user?.id ? "bg-primary/5" : ""}
                            >
                              <TableCell>
                                {index === 0 && <Crown className="h-5 w-5 text-yellow-500" />}
                                {index === 1 && <span className="text-gray-400 font-bold">2nd</span>}
                                {index === 2 && <span className="text-amber-700 font-bold">3rd</span>}
                                {index > 2 && <span>{index + 1}th</span>}
                              </TableCell>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                  <div 
                                    className="w-3 h-3 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  {entry.userName}
                                </div>
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {entry.countryName || "—"}
                              </TableCell>
                              <TableCell className="text-right">{entry.territoriesOwned}</TableCell>
                              <TableCell className="text-right">{entry.battlesWon}</TableCell>
                              <TableCell className="text-right font-bold">{entry.score.toLocaleString()}</TableCell>
                            </TableRow>
                          ))}
                          {(!leaderboard || leaderboard.length === 0) && (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                                No players have joined this season yet
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="battles">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Swords className="h-5 w-5 text-red-500" />
                        Battle History
                      </CardTitle>
                      <CardDescription>
                        Recent conflicts across the realm
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-[500px]">
                        <div className="space-y-4">
                          {battles?.map((battle) => (
                            <div 
                              key={battle.id}
                              className={`p-4 rounded-lg border ${
                                battle.attackerWon ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <Badge variant={battle.attackerWon ? "default" : "destructive"}>
                                    {battle.attackerWon ? "Victory" : "Defeat"}
                                  </Badge>
                                  <span className="text-sm text-muted-foreground">
                                    {format(new Date(battle.createdAt), "MMM d, h:mm a")}
                                  </span>
                                </div>
                                <Badge variant="outline">{battle.territoryName}</Badge>
                              </div>
                              <div className="grid grid-cols-3 gap-4 text-center">
                                <div>
                                  <p className="font-medium">{battle.attackerName}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {battle.attackerTroops} troops
                                  </p>
                                  <p className="text-xs text-red-500">-{battle.attackerLosses} lost</p>
                                </div>
                                <div className="flex items-center justify-center">
                                  <Swords className="h-6 w-6 text-muted-foreground" />
                                </div>
                                <div>
                                  <p className="font-medium">{battle.defenderName || "Unclaimed"}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {battle.defenderTroops} troops
                                  </p>
                                  <p className="text-xs text-red-500">-{battle.defenderLosses} lost</p>
                                </div>
                              </div>
                            </div>
                          ))}
                          {(!battles || battles.length === 0) && (
                            <div className="text-center text-muted-foreground py-12">
                              <Swords className="h-12 w-12 mx-auto mb-4 opacity-30" />
                              <p>No battles have been fought this season</p>
                            </div>
                          )}
                        </div>
                      </ScrollArea>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="how-to-play">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Zap className="h-5 w-5 text-yellow-500" />
                          Earning Resources
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          Your real work in Day Zero earns you troops and orders for the war game. The more impactful your work, the greater the rewards!
                        </p>
                        {gameConfig && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between p-3 rounded-lg bg-purple-500/10">
                              <span className="font-medium">Company Goals</span>
                              <span>+{gameConfig.rewards.company.troops} troops/hr, +{gameConfig.rewards.company.orders} orders/hr</span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-blue-500/10">
                              <span className="font-medium">Team Goals</span>
                              <span>+{gameConfig.rewards.team.troops} troops/hr, +{gameConfig.rewards.team.orders} orders/hr</span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-green-500/10">
                              <span className="font-medium">Personal Goals</span>
                              <span>+{gameConfig.rewards.personal.troops} troops/hr, +{gameConfig.rewards.personal.orders} orders/hr</span>
                            </div>
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground">
                          Daily caps prevent overwork: max {gameConfig?.dailyCaps.maxProductiveHours || 8} productive hours per day.
                        </p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Sword className="h-5 w-5 text-red-500" />
                          Combat Rules
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          Battles use Risk-inspired dice mechanics. The more troops you commit, the better your odds!
                        </p>
                        <ul className="space-y-2 text-sm">
                          <li className="flex items-start gap-2">
                            <ChevronRight className="h-4 w-4 mt-0.5 text-primary" />
                            <span>Attackers roll up to 3 dice, defenders roll up to 2</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <ChevronRight className="h-4 w-4 mt-0.5 text-primary" />
                            <span>Highest dice are compared; ties go to the defender</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <ChevronRight className="h-4 w-4 mt-0.5 text-primary" />
                            <span>Must leave at least 1 troop behind when attacking</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <ChevronRight className="h-4 w-4 mt-0.5 text-primary" />
                            <span>Each order costs 1 Order token to execute</span>
                          </li>
                        </ul>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Trophy className="h-5 w-5 text-yellow-500" />
                          Scoring & Rewards
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          At the end of each quarter, scores are tallied and badges are awarded to top players.
                        </p>
                        <ul className="space-y-2 text-sm">
                          <li className="flex items-start gap-2">
                            <Star className="h-4 w-4 mt-0.5 text-yellow-500" />
                            <span>Territory value × 100 points each</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Star className="h-4 w-4 mt-0.5 text-yellow-500" />
                            <span>Territories conquered × 50 points</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Star className="h-4 w-4 mt-0.5 text-yellow-500" />
                            <span>Battles won × 20 points</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Star className="h-4 w-4 mt-0.5 text-yellow-500" />
                            <span>Total troops earned count toward score</span>
                          </li>
                        </ul>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Crown className="h-5 w-5 text-purple-500" />
                          Annual Championship
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          Quarterly scores aggregate into an annual championship. Win badges each quarter and compete for the Annual Champion title!
                        </p>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-yellow-500">Q{season?.quarter} Conqueror</Badge>
                            <span className="text-sm text-muted-foreground">1st Place</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className="bg-gray-400">Q{season?.quarter} Commander</Badge>
                            <span className="text-sm text-muted-foreground">2nd Place</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className="bg-amber-700">Q{season?.quarter} Warlord</Badge>
                            <span className="text-sm text-muted-foreground">3rd Place</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </main>
        </div>
      </div>

      <Dialog open={claimDialogOpen} onOpenChange={setClaimDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Claim Territory</DialogTitle>
            <DialogDescription>
              Claim "{selectedTerritory?.name}" as your home territory. This will be your base of operations for the season.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              You can only claim one home territory at the start. Expand your realm through conquest!
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClaimDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={() => selectedTerritory && claimTerritoryMutation.mutate(selectedTerritory.id)}
              disabled={claimTerritoryMutation.isPending}
              data-testid="btn-confirm-claim"
            >
              {claimTerritoryMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              <Flag className="h-4 w-4 mr-2" />
              Claim Territory
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {orderType === "reinforce" && "Reinforce Territory"}
              {orderType === "attack" && "Attack Territory"}
              {orderType === "support" && "Support Ally"}
            </DialogTitle>
            <DialogDescription>
              {orderType === "reinforce" && `Move troops from your pool to ${selectedTerritory?.name}`}
              {orderType === "attack" && `Launch an assault on ${selectedTerritory?.name}`}
              {orderType === "support" && "Send troops to help an ally defend"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {orderType === "attack" && (() => {
              // Check adjacency in both directions
              const validSourceTerritories = myTerritories.filter(t => 
                t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") ||
                selectedTerritory?.adjacentTerritoryIds?.includes(t.id)
              );
              return (
                <div className="space-y-2">
                  <Label>Attack From</Label>
                  {validSourceTerritories.length > 0 ? (
                    <Select 
                      value={validSourceTerritories[0]?.id || ""}
                      onValueChange={(v) => {}}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select source territory" />
                      </SelectTrigger>
                      <SelectContent>
                        {validSourceTerritories.map(t => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name} ({t.defenseStrength} troops)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700">
                      <p className="text-sm text-red-600 dark:text-red-400">
                        No adjacent territories available to attack from. You need to own a territory next to this one.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
            
            <div className="space-y-2">
              <Label>Troops to Commit</Label>
              <Input 
                type="number" 
                min={1} 
                max={orderType === "reinforce" ? playerCountry?.troops : 
                     myTerritories.find(t => t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") || selectedTerritory?.adjacentTerritoryIds?.includes(t.id))?.defenseStrength || 1}
                value={troopsCommitted}
                onChange={(e) => setTroopsCommitted(parseInt(e.target.value) || 1)}
              />
              <p className="text-xs text-muted-foreground">
                {orderType === "reinforce" && `Available: ${playerCountry?.troops || 0} troops`}
                {orderType === "attack" && "Remember: you must leave at least 1 troop behind"}
              </p>
            </div>
            
            <div className={`p-3 rounded-lg ${(playerCountry?.orders || 0) < 1 ? 'bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700' : 'bg-muted'}`}>
              <p className="text-sm">
                <span className="font-medium">Cost:</span> 1 Order
              </p>
              <p className={`text-xs ${(playerCountry?.orders || 0) < 1 ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                {(playerCountry?.orders || 0) < 1 
                  ? "⚠️ No orders available! Track time on goals to earn more."
                  : `You have ${playerCountry?.orders || 0} orders available`
                }
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrderDialogOpen(false)}>Cancel</Button>
            {(() => {
              // Check adjacency in both directions for attack source
              const sourceTerritory = orderType === "attack" 
                ? myTerritories.find(t => t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") || selectedTerritory?.adjacentTerritoryIds?.includes(t.id))
                : selectedTerritory;
              const hasNoSourceTerritory = orderType === "attack" && !sourceTerritory;
              
              return (
                <Button 
                  onClick={() => {
                    createOrderMutation.mutate({
                      orderType,
                      sourceTerritoryId: sourceTerritory?.id,
                      targetTerritoryId: orderType === "attack" ? selectedTerritory?.id : undefined,
                      troopsCommitted,
                    });
                  }}
                  disabled={createOrderMutation.isPending || (playerCountry?.orders || 0) < 1 || hasNoSourceTerritory}
                  data-testid="btn-execute-order"
                >
                  {createOrderMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Execute Order
                </Button>
              );
            })()}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={countryNameDialogOpen} onOpenChange={setCountryNameDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Name Your Country</DialogTitle>
            <DialogDescription>
              Give your realm a name that will strike fear into your enemies!
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label>Country Name</Label>
            <Input 
              value={newCountryName}
              onChange={(e) => setNewCountryName(e.target.value)}
              placeholder="e.g., The Iron Empire"
              className="mt-2"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCountryNameDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={() => updateCountryNameMutation.mutate(newCountryName)}
              disabled={!newCountryName.trim() || updateCountryNameMutation.isPending}
            >
              {updateCountryNameMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              <Crown className="h-4 w-4 mr-2" />
              Name Country
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={expandDialogOpen} onOpenChange={setExpandDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Expand to {selectedTerritory?.name}</DialogTitle>
            <DialogDescription>
              Transfer troops from an adjacent territory to claim this unclaimed land.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {(() => {
              // Check adjacency in both directions
              const adjacentOwnedTerritories = myTerritories.filter(t => 
                t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") ||
                selectedTerritory?.adjacentTerritoryIds?.includes(t.id)
              );
              
              const selectedSource = adjacentOwnedTerritories.find(t => t.id === expandSourceId) || adjacentOwnedTerritories[0];
              const maxTroops = selectedSource ? Math.max(0, (selectedSource.defenseStrength || 0) - 1) : 0;
              
              if (adjacentOwnedTerritories.length === 0) {
                return (
                  <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700">
                    <p className="text-sm text-red-600 dark:text-red-400">
                      No adjacent territories available to expand from.
                    </p>
                  </div>
                );
              }
              
              return (
                <>
                  <div className="space-y-2">
                    <Label>Expand From</Label>
                    <Select 
                      value={expandSourceId || adjacentOwnedTerritories[0]?.id || ""}
                      onValueChange={(v) => {
                        setExpandSourceId(v);
                        setExpandTroops(1);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select source territory" />
                      </SelectTrigger>
                      <SelectContent>
                        {adjacentOwnedTerritories.map(t => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name} ({t.defenseStrength} troops)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Troops to Transfer</Label>
                    <Input 
                      type="number" 
                      min={1} 
                      max={maxTroops}
                      value={expandTroops}
                      onChange={(e) => setExpandTroops(Math.min(Math.max(1, parseInt(e.target.value) || 1), maxTroops))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Available: {maxTroops} troops (must leave 1 behind to defend)
                    </p>
                    {maxTroops === 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        ⚠️ Not enough troops in source territory. Need at least 2 troops to expand (1 to transfer, 1 to stay).
                      </p>
                    )}
                  </div>
                  
                  <div className="p-3 rounded-lg bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700">
                    <p className="text-sm text-green-700 dark:text-green-400">
                      <span className="font-medium">Free Expansion:</span> No order cost to claim unclaimed territory!
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpandDialogOpen(false)}>Cancel</Button>
            {(() => {
              // Check adjacency in both directions
              const adjacentOwnedTerritories = myTerritories.filter(t => 
                t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") ||
                selectedTerritory?.adjacentTerritoryIds?.includes(t.id)
              );
              const selectedSource = adjacentOwnedTerritories.find(t => t.id === expandSourceId) || adjacentOwnedTerritories[0];
              const maxTroops = selectedSource ? Math.max(0, (selectedSource.defenseStrength || 0) - 1) : 0;
              
              return (
                <Button 
                  onClick={() => {
                    const sourceId = expandSourceId || adjacentOwnedTerritories[0]?.id;
                    if (sourceId && selectedTerritory) {
                      expandTerritoryMutation.mutate({
                        sourceTerritoryId: sourceId,
                        targetTerritoryId: selectedTerritory.id,
                        troopsToTransfer: expandTroops,
                      });
                    }
                  }}
                  disabled={expandTerritoryMutation.isPending || adjacentOwnedTerritories.length === 0 || maxTroops < 1 || expandTroops < 1}
                  data-testid="btn-confirm-expand"
                >
                  {expandTerritoryMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  <ArrowRightCircle className="h-4 w-4 mr-2" />
                  Expand Territory
                </Button>
              );
            })()}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
