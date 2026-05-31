import { useState, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Delaunay } from "d3-delaunay";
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
import { Sword, Shield, Users, Map as MapIcon, Trophy, Swords, Crown, Target, Flag, Globe, ChevronRight, Loader2, Info, Star, Zap, ArrowRightCircle, Dices } from "lucide-react";
import DiceBattleAnimation from "@/components/dice-battle-animation";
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
  ownerCountryName: string | null;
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
  attackerRolls: number[];
  defenderRolls: number[];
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
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastTouch, setLastTouch] = useState<{ x: number; y: number } | null>(null);
  const [lastPinchDistance, setLastPinchDistance] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const MAP_WIDTH = 1000;
  const MAP_HEIGHT = 625;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 4;
  
  const getContinentColor = (territoryName: string): string => {
    const continent = TERRITORY_CONTINENTS[territoryName];
    return continent ? CONTINENT_COLORS[continent] : "#9CA3AF";
  };

  const getAdjacentIds = (territory: Territory | null) => {
    if (!territory) return [];
    const ids: string[] = [...(territory.adjacentTerritoryIds || [])];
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

  const voronoiPolygons = useMemo(() => {
    if (territories.length === 0) return new Map<string, string>();
    
    const points: [number, number][] = territories.map(t => [
      t.mapX * 10,
      t.mapY * 6.25
    ]);
    
    const delaunay = Delaunay.from(points);
    const voronoi = delaunay.voronoi([0, 0, MAP_WIDTH, MAP_HEIGHT]);
    
    const polygonMap = new Map<string, string>();
    territories.forEach((territory, index) => {
      const cell = voronoi.cellPolygon(index);
      if (cell) {
        const pathData = cell.map((pt, i) => 
          (i === 0 ? 'M' : 'L') + pt[0].toFixed(1) + ',' + pt[1].toFixed(1)
        ).join(' ') + ' Z';
        polygonMap.set(territory.id, pathData);
      }
    });
    
    return polygonMap;
  }, [territories]);

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.5, MAX_ZOOM));
  };

  const handleZoomOut = () => {
    setZoom(prev => {
      const newZoom = Math.max(prev - 0.5, MIN_ZOOM);
      if (newZoom === 1) setPan({ x: 0, y: 0 });
      return newZoom;
    });
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const clampPan = (newPan: { x: number; y: number }, currentZoom: number) => {
    const maxPanX = (currentZoom - 1) * 50;
    const maxPanY = (currentZoom - 1) * 31.25;
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, newPan.x)),
      y: Math.max(-maxPanY, Math.min(maxPanY, newPan.y))
    };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && zoom > 1) {
      setIsPanning(true);
      setLastTouch({ x: e.touches[0].clientX, y: e.touches[0].clientY });
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      setLastPinchDistance(dist);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && lastPinchDistance !== null) {
      e.preventDefault();
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = dist - lastPinchDistance;
      const zoomDelta = delta * 0.01;
      setZoom(prev => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + zoomDelta)));
      setLastPinchDistance(dist);
    } else if (isPanning && lastTouch && e.touches.length === 1) {
      const deltaX = (e.touches[0].clientX - lastTouch.x) / zoom;
      const deltaY = (e.touches[0].clientY - lastTouch.y) / zoom;
      setPan(prev => clampPan({ x: prev.x + deltaX, y: prev.y + deltaY }, zoom));
      setLastTouch({ x: e.touches[0].clientX, y: e.touches[0].clientY });
    }
  };

  const handleTouchEnd = () => {
    setIsPanning(false);
    setLastTouch(null);
    setLastPinchDistance(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.2 : 0.2;
    setZoom(prev => {
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta));
      if (newZoom === 1) setPan({ x: 0, y: 0 });
      return newZoom;
    });
  };

  const viewBoxWidth = MAP_WIDTH / zoom;
  const viewBoxHeight = MAP_HEIGHT / zoom;
  const viewBoxX = (MAP_WIDTH - viewBoxWidth) / 2 - pan.x * (MAP_WIDTH / 100);
  const viewBoxY = (MAP_HEIGHT - viewBoxHeight) / 2 - pan.y * (MAP_HEIGHT / 100);

  return (
    <div className="relative w-full rounded-lg overflow-hidden shadow-xl" style={{ aspectRatio: '16/10' }}>
      <div 
        className="absolute inset-0"
        style={{ 
          background: 'linear-gradient(135deg, #2a3f5f 0%, #1a2a45 50%, #152238 100%)',
        }}
      />
      
      <div className="absolute top-2 right-2 z-20 flex flex-col gap-1">
        <button
          onClick={handleZoomIn}
          disabled={zoom >= MAX_ZOOM}
          className="w-8 h-8 bg-slate-800/90 hover:bg-slate-700 text-white rounded flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed border border-slate-600"
          data-testid="btn-zoom-in"
        >
          <span className="text-lg font-bold">+</span>
        </button>
        <button
          onClick={handleZoomOut}
          disabled={zoom <= MIN_ZOOM}
          className="w-8 h-8 bg-slate-800/90 hover:bg-slate-700 text-white rounded flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed border border-slate-600"
          data-testid="btn-zoom-out"
        >
          <span className="text-lg font-bold">−</span>
        </button>
        {zoom > 1 && (
          <button
            onClick={handleResetZoom}
            className="w-8 h-8 bg-amber-600/90 hover:bg-amber-500 text-white rounded flex items-center justify-center text-xs font-bold border border-amber-500"
            data-testid="btn-zoom-reset"
          >
            ↺
          </button>
        )}
      </div>
      
      {zoom > 1 && (
        <div className="absolute bottom-2 left-2 z-20 bg-slate-800/90 text-white text-xs px-2 py-1 rounded border border-slate-600">
          {Math.round(zoom * 100)}% • Drag to pan
        </div>
      )}
      
      <div
        ref={containerRef}
        className="w-full h-full touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
      >
        <svg 
          viewBox={`${viewBoxX} ${viewBoxY} ${viewBoxWidth} ${viewBoxHeight}`} 
          className="w-full h-full relative z-10"
          style={{ cursor: zoom > 1 ? 'grab' : 'default' }}
        >
          <defs>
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
            <filter id="dropShadow">
              <feDropShadow dx="1" dy="1" stdDeviation="1" floodOpacity="0.3"/>
            </filter>
          </defs>
          
          <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="#4a6d8c" />
          
          {territories.map((territory) => {
            const pathData = voronoiPolygons.get(territory.id);
            if (!pathData) return null;
            
            const isSelected = selectedTerritory?.id === territory.id;
            const isHovered = hoveredTerritory === territory.id;
            const isAdjacent = selectedAdjacentIds.includes(territory.id) || hoveredAdjacentIds.includes(territory.id);
            const baseColor = territory.ownerId 
              ? playerColorMap.get(territory.ownerId) || "#6B7280"
              : getContinentColor(territory.name);
            
            const x = territory.mapX * 10;
            const y = territory.mapY * 6.25;
            
            return (
              <g 
                key={territory.id}
                className="cursor-pointer"
                onClick={() => onSelectTerritory(territory)}
                onMouseEnter={() => setHoveredTerritory(territory.id)}
                onMouseLeave={() => setHoveredTerritory(null)}
                data-testid={`territory-${territory.id}`}
              >
                <path
                  d={pathData}
                  fill={baseColor}
                  stroke={isSelected ? "#FFD700" : isAdjacent ? "#FFA500" : "#1a1a1a"}
                  strokeWidth={isSelected ? 3 : isAdjacent ? 2 : 1}
                  filter={isSelected ? "url(#selectedGlow)" : undefined}
                  style={{ 
                    transition: 'all 0.15s ease',
                    filter: isHovered ? 'brightness(1.2)' : isAdjacent ? 'brightness(1.1)' : 'none',
                    opacity: isHovered || isSelected || isAdjacent ? 1 : 0.95
                  }}
                />
                
                {(territory.defenseStrength || 0) > 0 && (
                  <>
                    <circle cx={x} cy={y} r="14" fill="rgba(0,0,0,0.7)" stroke="#d4af37" strokeWidth="2"/>
                    <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" 
                      style={{ fontSize: '11px', fill: '#ffd700', fontWeight: 'bold' }}>
                      {territory.defenseStrength}
                    </text>
                  </>
                )}
                
                <text 
                  x={x} 
                  y={y + ((territory.defenseStrength || 0) > 0 ? 20 : 0)} 
                  textAnchor="middle" 
                  dominantBaseline="middle"
                  filter="url(#dropShadow)"
                  style={{ 
                    fontSize: '8px', 
                    fill: '#ffffff', 
                    fontWeight: '600',
                    textShadow: '1px 1px 2px rgba(0,0,0,0.8)'
                  }}
                >
                  {territory.name.length > 14 ? territory.name.slice(0, 12) + ".." : territory.name}
                </text>
              </g>
            );
          })}
          
          <g transform="translate(20, 510)">
            <rect x="0" y="0" width="180" height="105" rx="4" fill="rgba(20, 20, 30, 0.9)" stroke="#4a5568"/>
            <text x="90" y="18" textAnchor="middle" style={{ fontSize: '11px', fill: '#e8dcc4', fontWeight: 'bold' }}>CONTINENTS</text>
            {Object.entries(CONTINENT_COLORS).map(([name, color], i) => (
              <g key={name} transform={`translate(${(i % 2) * 85 + 10}, ${Math.floor(i / 2) * 24 + 28})`}>
                <rect x="0" y="0" width="75" height="20" rx="3" fill={color} stroke="#2a2a2a" strokeWidth="1"/>
                <text x="37" y="13" textAnchor="middle" style={{ fontSize: '8px', fill: '#1a1a1a', fontWeight: 'bold' }}>
                  {name}
                </text>
              </g>
            ))}
          </g>
          
          <text x="500" y="25" textAnchor="middle" style={{ fontSize: '22px', fill: '#e8dcc4', fontWeight: 'bold', fontFamily: 'serif' }}>
            ⚔ WORLD AT WORK ⚔
          </text>
          <text x="500" y="620" textAnchor="middle" style={{ fontSize: '10px', fill: '#9ca3af', fontStyle: 'italic' }}>
            {territories.length} Territories • 6 Continents • Pinch or use buttons to zoom
          </text>
        </svg>
      </div>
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
  const [orderType, setOrderType] = useState<"reinforce" | "attack" | "support" | "transfer">("reinforce");
  const [transferSourceId, setTransferSourceId] = useState<string>("");
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [transferTroops, setTransferTroops] = useState(1);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [troopsCommitted, setTroopsCommitted] = useState(1);
  const [expandTroops, setExpandTroops] = useState(1);
  const [expandSourceId, setExpandSourceId] = useState<string>("");
  const [targetTerritoryId, setTargetTerritoryId] = useState<string>("");
  const [attackFromTerritoryId, setAttackFromTerritoryId] = useState<string>("");
  const [countryNameDialogOpen, setCountryNameDialogOpen] = useState(false);
  const [newCountryName, setNewCountryName] = useState("");
  const [diceBattleOpen, setDiceBattleOpen] = useState(false);
  const [diceBattleData, setDiceBattleData] = useState<{
    attackerName: string;
    defenderName: string;
    territoryName: string;
    attackerTroops: number;
    defenderTroops: number;
    attackerRolls: number[];
    defenderRolls: number[];
    attackerLosses: number;
    defenderLosses: number;
    attackerWon: boolean;
  } | null>(null);
  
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
    onSuccess: (data, variables) => {
      const battleResult = data.result?.battleResult;
      
      if (variables.orderType === "attack" && battleResult) {
        setDiceBattleData({
          attackerName: user?.name || "You",
          defenderName: battleResult.defenderName || selectedTerritory?.ownerName || "Undefended",
          territoryName: selectedTerritory?.name || "Territory",
          attackerTroops: battleResult.attackerTroops,
          defenderTroops: battleResult.defenderTroops,
          attackerRolls: battleResult.attackerRolls || [],
          defenderRolls: battleResult.defenderRolls || [],
          attackerLosses: battleResult.attackerLosses,
          defenderLosses: battleResult.defenderLosses,
          attackerWon: battleResult.attackerWon,
        });
        setDiceBattleOpen(true);
      } else if (data.result?.success) {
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
        <title>World at Work | Family OS</title>
        <meta name="description" content="Strategic war game where real work earns you troops and orders to conquer territories" />
      </Helmet>
      <div className="flex h-screen bg-background">
        <Sidebar user={user} teams={teams} selectedTeamId="" onTeamChange={() => {}} />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 overflow-auto p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-4 md:space-y-6 overflow-hidden">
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
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Card data-testid="card-troops" className="cursor-help">
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                                <Shield className="h-3 w-3" />
                                Troops (Soldiers)
                              </p>
                              <p className="text-3xl font-bold text-blue-600">{playerCountry?.troops || 0}</p>
                              <p className="text-xs text-muted-foreground mt-1">
                                +{playerCountry?.troopsEarnedToday || 0} earned today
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
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-xs">
                      <p className="font-semibold">Troops = Your Soldiers</p>
                      <p className="text-sm text-muted-foreground">
                        Troops fight and die in battles. Deploy them to territories or use them to attack enemies. Lost troops are gone forever!
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Card data-testid="card-orders" className="cursor-help">
                        <CardContent className="pt-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                                <Zap className="h-3 w-3" />
                                Orders (Action Points)
                              </p>
                              <p className="text-3xl font-bold text-amber-600">{playerCountry?.orders || 0}</p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {playerCountry?.totalOrdersSpent || 0} used total
                              </p>
                            </div>
                            <Zap className="h-10 w-10 text-amber-500/30" />
                          </div>
                        </CardContent>
                      </Card>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-xs">
                      <p className="font-semibold">Orders = Action Points</p>
                      <p className="text-sm text-muted-foreground">
                        Each action (attack, reinforce, transfer) costs 1 Order. Orders are spent to issue commands, not lost in battle.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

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
                <TabsList className="w-full justify-start overflow-x-auto flex-nowrap">
                  <TabsTrigger value="overview" data-testid="tab-overview" className="shrink-0">
                    <MapIcon className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">World Map</span>
                    <span className="sm:hidden">Map</span>
                  </TabsTrigger>
                  <TabsTrigger value="leaderboard" data-testid="tab-leaderboard" className="shrink-0">
                    <Trophy className="h-4 w-4 mr-2" />
                    Leaderboard
                  </TabsTrigger>
                  <TabsTrigger value="battles" data-testid="tab-battles" className="shrink-0">
                    <Swords className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">Battle History</span>
                    <span className="sm:hidden">Battles</span>
                  </TabsTrigger>
                  <TabsTrigger value="how-to-play" data-testid="tab-how-to-play" className="shrink-0">
                    <Info className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">How to Play</span>
                    <span className="sm:hidden">Help</span>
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
                                ? `Controlled by ${selectedTerritory.ownerName || "Unknown"}${selectedTerritory.ownerCountryName ? ` of "${selectedTerritory.ownerCountryName}"` : ""}`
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
                              
                              {selectedTerritory.ownerId === user?.id && (selectedTerritory.defenseStrength || 0) > 1 && (() => {
                                // Find adjacent territories that user also owns
                                const adjacentOwnedByMe = myTerritories.filter(t => 
                                  t.id !== selectedTerritory.id && (
                                    t.adjacentTerritoryIds?.includes(selectedTerritory.id) ||
                                    selectedTerritory.adjacentTerritoryIds?.includes(t.id)
                                  )
                                );
                                return adjacentOwnedByMe.length > 0 ? (
                                  <Button 
                                    className="w-full" 
                                    variant="outline"
                                    onClick={() => {
                                      setTransferSourceId(selectedTerritory.id);
                                      setTransferTroops(1);
                                      setTransferTargetId("");
                                      setTransferDialogOpen(true);
                                    }}
                                    data-testid="btn-transfer"
                                  >
                                    <ArrowRightCircle className="h-4 w-4 mr-2" />
                                    Transfer Troops
                                  </Button>
                                ) : null;
                              })()}
                              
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
                    <Card className="md:col-span-2 bg-gradient-to-r from-blue-500/5 to-amber-500/5">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Info className="h-5 w-5 text-primary" />
                          Understanding Your Resources
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-3">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center">
                                <Shield className="h-6 w-6 text-blue-600" />
                              </div>
                              <div>
                                <h4 className="font-bold text-blue-600">TROOPS (Soldiers)</h4>
                                <p className="text-sm text-muted-foreground">Your fighting forces</p>
                              </div>
                            </div>
                            <ul className="text-sm space-y-1 ml-15 pl-4 border-l-2 border-blue-500/30">
                              <li>Used to attack and defend territories</li>
                              <li>Lost in battle based on dice rolls</li>
                              <li>Deployed to territories to defend them</li>
                              <li className="text-red-500 font-medium">⚠️ Lost troops are gone forever!</li>
                            </ul>
                          </div>
                          <div className="space-y-3">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-amber-500/20 flex items-center justify-center">
                                <Zap className="h-6 w-6 text-amber-600" />
                              </div>
                              <div>
                                <h4 className="font-bold text-amber-600">ORDERS (Action Points)</h4>
                                <p className="text-sm text-muted-foreground">Your command currency</p>
                              </div>
                            </div>
                            <ul className="text-sm space-y-1 ml-15 pl-4 border-l-2 border-amber-500/30">
                              <li>Spent to issue commands (1 per action)</li>
                              <li>Used for: Attack, Reinforce, Transfer</li>
                              <li>NOT lost in battle - only spent on actions</li>
                              <li className="text-green-500 font-medium">✓ Earn more by tracking work time</li>
                            </ul>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Zap className="h-5 w-5 text-yellow-500" />
                          Earning Resources
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          Your real work in Family OS earns you troops and orders for the war game. The more impactful your work, the greater the rewards!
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
                          <Dices className="h-5 w-5 text-red-500" />
                          Dice Battle System
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-muted-foreground">
                          Battles use Risk-inspired dice combat. Luck plays a role - underdogs can win!
                        </p>
                        
                        <div className="bg-muted/50 rounded-lg p-4 space-y-3">
                          <h4 className="font-semibold flex items-center gap-2">
                            <Sword className="h-4 w-4 text-red-500" />
                            How Battles Work
                          </h4>
                          <ol className="space-y-2 text-sm list-decimal list-inside">
                            <li>Both sides roll dice (attacker: up to 3, defender: up to 2)</li>
                            <li>Dice are sorted highest to lowest</li>
                            <li>Highest attacker die vs highest defender die</li>
                            <li>If attacker's die is higher → defender loses 1 troop</li>
                            <li>If tie or lower → attacker loses 1 troop</li>
                            <li>Repeat for each pair of dice</li>
                            <li>Continue rounds until one side has no troops</li>
                          </ol>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div className="bg-green-500/10 rounded-lg p-3">
                            <p className="font-medium text-green-700 dark:text-green-400">Attacker Advantage</p>
                            <p className="text-muted-foreground">Roll up to 3 dice (more chances to win)</p>
                          </div>
                          <div className="bg-blue-500/10 rounded-lg p-3">
                            <p className="font-medium text-blue-700 dark:text-blue-400">Defender Advantage</p>
                            <p className="text-muted-foreground">Ties favor defender (safety bonus)</p>
                          </div>
                        </div>

                        <div className="bg-amber-500/10 rounded-lg p-3 text-sm">
                          <p className="font-medium text-amber-700 dark:text-amber-400 flex items-center gap-2">
                            <Info className="h-4 w-4" />
                            Pro Tip
                          </p>
                          <p className="text-muted-foreground">Attack with 3:1 troop advantage to minimize luck factor. Must leave 1 troop behind when attacking.</p>
                        </div>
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
              // Auto-select first if not yet selected or selection is invalid
              const currentSelection = attackFromTerritoryId && validSourceTerritories.some(t => t.id === attackFromTerritoryId)
                ? attackFromTerritoryId
                : validSourceTerritories[0]?.id || "";
              return (
                <div className="space-y-2">
                  <Label>Attack From</Label>
                  {validSourceTerritories.length > 0 ? (
                    <Select 
                      value={currentSelection}
                      onValueChange={(v) => setAttackFromTerritoryId(v)}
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
            
            {(() => {
              // Get max troops based on selected source territory for attacks
              const validSourceTerritories = myTerritories.filter(t => 
                t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") ||
                selectedTerritory?.adjacentTerritoryIds?.includes(t.id)
              );
              const selectedSourceId = attackFromTerritoryId && validSourceTerritories.some(t => t.id === attackFromTerritoryId)
                ? attackFromTerritoryId
                : validSourceTerritories[0]?.id;
              const sourceTerritory = myTerritories.find(t => t.id === selectedSourceId);
              const maxTroops = orderType === "reinforce" 
                ? (playerCountry?.troops || 1) 
                : (sourceTerritory?.defenseStrength || 1);
              
              return (
                <div className="space-y-2">
                  <Label>Troops to Commit</Label>
                  <Input 
                    type="number" 
                    min={1} 
                    max={maxTroops}
                    value={troopsCommitted}
                    onChange={(e) => setTroopsCommitted(parseInt(e.target.value) || 0)}
                    onBlur={() => {
                      setTroopsCommitted(Math.min(Math.max(1, troopsCommitted), maxTroops));
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    {orderType === "reinforce" && `Available: ${playerCountry?.troops || 0} troops`}
                    {orderType === "attack" && `Available: ${sourceTerritory?.defenseStrength || 0} troops (must leave 1 behind)`}
                  </p>
                </div>
              );
            })()}
            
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
              // Use the selected attack source territory, or find first valid one as fallback
              const validSourceTerritories = myTerritories.filter(t => 
                t.adjacentTerritoryIds?.includes(selectedTerritory?.id || "") ||
                selectedTerritory?.adjacentTerritoryIds?.includes(t.id)
              );
              const selectedSourceId = attackFromTerritoryId && validSourceTerritories.some(t => t.id === attackFromTerritoryId)
                ? attackFromTerritoryId
                : validSourceTerritories[0]?.id;
              const sourceTerritory = orderType === "attack" 
                ? myTerritories.find(t => t.id === selectedSourceId)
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
                      onChange={(e) => setExpandTroops(parseInt(e.target.value) || 0)}
                      onBlur={() => setExpandTroops(Math.min(Math.max(1, expandTroops), maxTroops))}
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
                  
                  <div className="p-3 rounded-lg bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700">
                    <p className="text-sm text-amber-700 dark:text-amber-400">
                      <span className="font-medium">Cost:</span> 1 Order ({playerCountry?.orders || 0} available)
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
              const hasOrder = (playerCountry?.orders || 0) >= 1;
              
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
                  disabled={expandTerritoryMutation.isPending || adjacentOwnedTerritories.length === 0 || maxTroops < 1 || expandTroops < 1 || !hasOrder}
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

      {/* Transfer Troops Dialog */}
      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Troops</DialogTitle>
            <DialogDescription>
              Move troops between your adjacent territories. This uses 1 order.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {(() => {
              const sourceTerritory = myTerritories.find(t => t.id === transferSourceId);
              const maxTroops = sourceTerritory ? Math.max(0, (sourceTerritory.defenseStrength || 0) - 1) : 0;
              
              // Find adjacent territories that user owns
              const adjacentOwnedByMe = myTerritories.filter(t => 
                t.id !== transferSourceId && (
                  t.adjacentTerritoryIds?.includes(transferSourceId) ||
                  sourceTerritory?.adjacentTerritoryIds?.includes(t.id)
                )
              );
              
              if (!sourceTerritory) {
                return (
                  <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700">
                    <p className="text-sm text-red-600 dark:text-red-400">
                      No source territory selected.
                    </p>
                  </div>
                );
              }
              
              return (
                <>
                  <div className="p-3 rounded-lg bg-muted border">
                    <p className="text-sm">
                      <span className="font-medium">From:</span> {sourceTerritory.name} ({sourceTerritory.defenseStrength} troops)
                    </p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Transfer To</Label>
                    <Select 
                      value={transferTargetId}
                      onValueChange={(v) => setTransferTargetId(v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select destination territory" />
                      </SelectTrigger>
                      <SelectContent>
                        {adjacentOwnedByMe.map(t => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name} ({t.defenseStrength} troops)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {adjacentOwnedByMe.length === 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        No adjacent territories you own to transfer to.
                      </p>
                    )}
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Troops to Transfer</Label>
                    <Input 
                      type="number" 
                      min={1} 
                      max={maxTroops}
                      value={transferTroops}
                      onChange={(e) => setTransferTroops(parseInt(e.target.value) || 0)}
                      onBlur={() => setTransferTroops(Math.min(Math.max(1, transferTroops), maxTroops))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Available: {maxTroops} troops (must leave 1 behind to defend)
                    </p>
                  </div>
                  
                  <div className="p-3 rounded-lg bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700">
                    <p className="text-sm text-amber-700 dark:text-amber-400">
                      <span className="font-medium">Cost:</span> 1 Order ({playerCountry?.orders || 0} available)
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferDialogOpen(false)}>Cancel</Button>
            {(() => {
              const sourceTerritory = myTerritories.find(t => t.id === transferSourceId);
              const maxTroops = sourceTerritory ? Math.max(0, (sourceTerritory.defenseStrength || 0) - 1) : 0;
              const hasOrder = (playerCountry?.orders || 0) >= 1;
              
              return (
                <Button 
                  onClick={() => {
                    if (transferSourceId && transferTargetId) {
                      createOrderMutation.mutate({
                        orderType: "transfer",
                        sourceTerritoryId: transferSourceId,
                        targetTerritoryId: transferTargetId,
                        troopsCommitted: transferTroops,
                      });
                      setTransferDialogOpen(false);
                    }
                  }}
                  disabled={createOrderMutation.isPending || !transferSourceId || !transferTargetId || maxTroops < 1 || transferTroops < 1 || !hasOrder}
                  data-testid="btn-confirm-transfer"
                >
                  {createOrderMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  <ArrowRightCircle className="h-4 w-4 mr-2" />
                  Transfer Troops
                </Button>
              );
            })()}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DiceBattleAnimation
        isOpen={diceBattleOpen}
        onClose={() => {
          setDiceBattleOpen(false);
          setDiceBattleData(null);
        }}
        battleData={diceBattleData}
      />
    </>
  );
}
