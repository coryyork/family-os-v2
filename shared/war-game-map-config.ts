// Risk-style World Map Configuration
// 6 Continents with ~25 territories each = 150+ territories for large player counts

export interface TerritoryConfig {
  name: string;
  continent: string;
  mapX: number; // 0-100 normalized coordinates
  mapY: number;
  baseValue: number; // Strategic importance 1-3
  adjacentTo: string[]; // Names of adjacent territories
}

export interface ContinentConfig {
  name: string;
  color: string;
  bonus: number; // Troops bonus for controlling entire continent
}

export const CONTINENTS: ContinentConfig[] = [
  { name: "Schataria", color: "#D4A574", bonus: 5 },    // Golden/Yellow
  { name: "Glacia", color: "#C97B84", bonus: 7 },       // Red/Pink
  { name: "Urza", color: "#6B8CAE", bonus: 5 },         // Blue
  { name: "Arillia", color: "#7FA87F", bonus: 2 },      // Green
  { name: "Arlas", color: "#A67C52", bonus: 3 },        // Brown
  { name: "Algos", color: "#8B7BB8", bonus: 2 },        // Purple
];

// 150 territories organized by continent
export const TERRITORIES: TerritoryConfig[] = [
  // ============================================
  // SCHATARIA (Northwest - Yellow/Gold) - 25 territories
  // ============================================
  { name: "Shalathra", continent: "Schataria", mapX: 8, mapY: 8, baseValue: 2, adjacentTo: ["Northern Schataria", "Azealon"] },
  { name: "Northern Schataria", continent: "Schataria", mapX: 15, mapY: 12, baseValue: 1, adjacentTo: ["Shalathra", "Azealon", "Travaria"] },
  { name: "Azealon", continent: "Schataria", mapX: 8, mapY: 20, baseValue: 2, adjacentTo: ["Shalathra", "Northern Schataria", "North Valoran"] },
  { name: "Travaria", continent: "Schataria", mapX: 18, mapY: 22, baseValue: 1, adjacentTo: ["Northern Schataria", "North Valoran", "South Valoran"] },
  { name: "North Valoran", continent: "Schataria", mapX: 10, mapY: 30, baseValue: 1, adjacentTo: ["Azealon", "Travaria", "South Valoran", "Kingdom of Sun"] },
  { name: "South Valoran", continent: "Schataria", mapX: 12, mapY: 40, baseValue: 2, adjacentTo: ["Travaria", "North Valoran", "Wraithiles", "Kingdom of Sun"] },
  { name: "Wraithiles", continent: "Schataria", mapX: 18, mapY: 45, baseValue: 1, adjacentTo: ["South Valoran", "Terrafen"] },
  { name: "Terrafen", continent: "Schataria", mapX: 15, mapY: 55, baseValue: 1, adjacentTo: ["Wraithiles", "Kingdom of Sun", "Northern Arlas"] },
  { name: "Kingdom of Sun", continent: "Schataria", mapX: 6, mapY: 58, baseValue: 3, adjacentTo: ["North Valoran", "South Valoran", "Terrafen"] },
  { name: "Valdris", continent: "Schataria", mapX: 5, mapY: 35, baseValue: 1, adjacentTo: ["North Valoran", "Kingdom of Sun"] },
  { name: "Stormhold", continent: "Schataria", mapX: 3, mapY: 25, baseValue: 1, adjacentTo: ["Azealon", "Valdris"] },
  { name: "Goldmere", continent: "Schataria", mapX: 20, mapY: 15, baseValue: 2, adjacentTo: ["Northern Schataria", "Travaria"] },
  { name: "Brightwood", continent: "Schataria", mapX: 7, mapY: 14, baseValue: 1, adjacentTo: ["Shalathra", "Northern Schataria", "Stormhold"] },
  { name: "Sunspire", continent: "Schataria", mapX: 11, mapY: 25, baseValue: 1, adjacentTo: ["Azealon", "North Valoran", "Travaria"] },
  { name: "Harrowgate", continent: "Schataria", mapX: 16, mapY: 35, baseValue: 1, adjacentTo: ["Travaria", "South Valoran", "Wraithiles"] },
  { name: "Emberfall", continent: "Schataria", mapX: 4, mapY: 48, baseValue: 1, adjacentTo: ["South Valoran", "Kingdom of Sun", "Valdris"] },
  { name: "Dawnhaven", continent: "Schataria", mapX: 2, mapY: 15, baseValue: 1, adjacentTo: ["Shalathra", "Stormhold", "Brightwood"] },
  { name: "Thornwich", continent: "Schataria", mapX: 12, mapY: 18, baseValue: 1, adjacentTo: ["Northern Schataria", "Azealon", "Goldmere"] },
  { name: "Mistral", continent: "Schataria", mapX: 21, mapY: 30, baseValue: 1, adjacentTo: ["Travaria", "Harrowgate", "White Tundra"] },
  { name: "Irondale", continent: "Schataria", mapX: 6, mapY: 42, baseValue: 1, adjacentTo: ["Valdris", "South Valoran", "Emberfall"] },
  { name: "Cresthaven", continent: "Schataria", mapX: 19, mapY: 52, baseValue: 1, adjacentTo: ["Wraithiles", "Terrafen", "Mistral"] },
  { name: "Willowmere", continent: "Schataria", mapX: 9, mapY: 50, baseValue: 1, adjacentTo: ["Kingdom of Sun", "Emberfall", "Terrafen"] },
  { name: "Ravencrest", continent: "Schataria", mapX: 3, mapY: 5, baseValue: 1, adjacentTo: ["Shalathra", "Dawnhaven"] },
  { name: "Shadowfen", continent: "Schataria", mapX: 17, mapY: 8, baseValue: 1, adjacentTo: ["Northern Schataria", "Goldmere"] },
  { name: "Oakshire", continent: "Schataria", mapX: 14, mapY: 48, baseValue: 1, adjacentTo: ["Wraithiles", "Cresthaven", "Willowmere"] },

  // ============================================
  // GLACIA (North-Central - Red/Pink) - 25 territories
  // ============================================
  { name: "White Tundra", continent: "Glacia", mapX: 28, mapY: 5, baseValue: 2, adjacentTo: ["Glice", "Mistral", "Fridigia"] },
  { name: "Glice", continent: "Glacia", mapX: 32, mapY: 8, baseValue: 1, adjacentTo: ["White Tundra", "Fridigia"] },
  { name: "Fridigia", continent: "Glacia", mapX: 38, mapY: 12, baseValue: 2, adjacentTo: ["White Tundra", "Glice", "Drakeland"] },
  { name: "Drakeland", continent: "Glacia", mapX: 45, mapY: 18, baseValue: 2, adjacentTo: ["Fridigia", "Ssizara", "Azissa"] },
  { name: "Azissa", continent: "Glacia", mapX: 50, mapY: 22, baseValue: 1, adjacentTo: ["Drakeland", "Ssizara", "Solador"] },
  { name: "Ssizara", continent: "Glacia", mapX: 48, mapY: 28, baseValue: 1, adjacentTo: ["Drakeland", "Azissa", "Shajera", "Myridia"] },
  { name: "Shajera", continent: "Glacia", mapX: 52, mapY: 35, baseValue: 2, adjacentTo: ["Ssizara", "Myridia", "Dreadmarch"] },
  { name: "Frostheim", continent: "Glacia", mapX: 25, mapY: 10, baseValue: 1, adjacentTo: ["White Tundra", "Glice"] },
  { name: "Coldreach", continent: "Glacia", mapX: 30, mapY: 15, baseValue: 1, adjacentTo: ["Glice", "Fridigia", "Frostheim"] },
  { name: "Icewind", continent: "Glacia", mapX: 35, mapY: 6, baseValue: 1, adjacentTo: ["Glice", "Fridigia"] },
  { name: "Snowpeak", continent: "Glacia", mapX: 40, mapY: 8, baseValue: 1, adjacentTo: ["Fridigia", "Icewind"] },
  { name: "Winterholt", continent: "Glacia", mapX: 26, mapY: 18, baseValue: 1, adjacentTo: ["Frostheim", "Coldreach", "White Tundra"] },
  { name: "Glacierfall", continent: "Glacia", mapX: 42, mapY: 14, baseValue: 1, adjacentTo: ["Fridigia", "Snowpeak", "Drakeland"] },
  { name: "Blizzardkeep", continent: "Glacia", mapX: 36, mapY: 20, baseValue: 2, adjacentTo: ["Coldreach", "Glacierfall", "Drakeland"] },
  { name: "Rimeheart", continent: "Glacia", mapX: 30, mapY: 25, baseValue: 1, adjacentTo: ["Winterholt", "Blizzardkeep"] },
  { name: "Frostmourne", continent: "Glacia", mapX: 44, mapY: 25, baseValue: 1, adjacentTo: ["Drakeland", "Azissa", "Glacierfall"] },
  { name: "Northwatch", continent: "Glacia", mapX: 23, mapY: 5, baseValue: 1, adjacentTo: ["White Tundra", "Frostheim"] },
  { name: "Icecrown", continent: "Glacia", mapX: 38, mapY: 3, baseValue: 2, adjacentTo: ["Icewind", "Snowpeak"] },
  { name: "Permafrost", continent: "Glacia", mapX: 33, mapY: 12, baseValue: 1, adjacentTo: ["Glice", "Coldreach", "Icewind"] },
  { name: "Avalanche", continent: "Glacia", mapX: 28, mapY: 22, baseValue: 1, adjacentTo: ["Winterholt", "Rimeheart", "Coldreach"] },
  { name: "Crystalvale", continent: "Glacia", mapX: 46, mapY: 10, baseValue: 1, adjacentTo: ["Snowpeak", "Glacierfall"] },
  { name: "Tundraheim", continent: "Glacia", mapX: 22, mapY: 14, baseValue: 1, adjacentTo: ["Northwatch", "Frostheim", "Winterholt"] },
  { name: "Sleethollow", continent: "Glacia", mapX: 40, mapY: 22, baseValue: 1, adjacentTo: ["Blizzardkeep", "Frostmourne", "Glacierfall"] },
  { name: "Chillfang", continent: "Glacia", mapX: 34, mapY: 28, baseValue: 1, adjacentTo: ["Rimeheart", "Blizzardkeep", "Sleethollow"] },
  { name: "Borealon", continent: "Glacia", mapX: 48, mapY: 18, baseValue: 1, adjacentTo: ["Drakeland", "Frostmourne", "Crystalvale"] },

  // ============================================
  // URZA (Northeast - Blue) - 25 territories
  // ============================================
  { name: "Uria", continent: "Urza", mapX: 68, mapY: 8, baseValue: 2, adjacentTo: ["Lunador", "Veylor"] },
  { name: "Lunador", continent: "Urza", mapX: 78, mapY: 8, baseValue: 2, adjacentTo: ["Uria", "Eastern Urza"] },
  { name: "Veylor", continent: "Urza", mapX: 70, mapY: 18, baseValue: 1, adjacentTo: ["Uria", "Central Urza", "Solador"] },
  { name: "Central Urza", continent: "Urza", mapX: 80, mapY: 18, baseValue: 1, adjacentTo: ["Lunador", "Veylor", "Eastern Urza", "Glendara"] },
  { name: "Eastern Urza", continent: "Urza", mapX: 88, mapY: 15, baseValue: 2, adjacentTo: ["Lunador", "Central Urza"] },
  { name: "Solador", continent: "Urza", mapX: 68, mapY: 28, baseValue: 1, adjacentTo: ["Veylor", "Azissa", "Glendara"] },
  { name: "Glendara", continent: "Urza", mapX: 78, mapY: 32, baseValue: 2, adjacentTo: ["Central Urza", "Solador", "Druhm"] },
  { name: "Starveil", continent: "Urza", mapX: 72, mapY: 12, baseValue: 1, adjacentTo: ["Uria", "Lunador", "Veylor"] },
  { name: "Moonhaven", continent: "Urza", mapX: 85, mapY: 10, baseValue: 1, adjacentTo: ["Lunador", "Eastern Urza"] },
  { name: "Twilight", continent: "Urza", mapX: 92, mapY: 20, baseValue: 1, adjacentTo: ["Eastern Urza", "Central Urza"] },
  { name: "Duskhollow", continent: "Urza", mapX: 75, mapY: 25, baseValue: 1, adjacentTo: ["Veylor", "Central Urza", "Solador"] },
  { name: "Nightfall", continent: "Urza", mapX: 82, mapY: 25, baseValue: 1, adjacentTo: ["Central Urza", "Glendara", "Duskhollow"] },
  { name: "Starfall", continent: "Urza", mapX: 65, mapY: 15, baseValue: 1, adjacentTo: ["Uria", "Veylor", "Solador"] },
  { name: "Eclipsia", continent: "Urza", mapX: 90, mapY: 28, baseValue: 1, adjacentTo: ["Twilight", "Central Urza", "Glendara"] },
  { name: "Celestia", continent: "Urza", mapX: 73, mapY: 5, baseValue: 2, adjacentTo: ["Uria", "Lunador", "Starveil"] },
  { name: "Nebulith", continent: "Urza", mapX: 88, mapY: 5, baseValue: 1, adjacentTo: ["Lunador", "Moonhaven", "Eastern Urza"] },
  { name: "Astralis", continent: "Urza", mapX: 95, mapY: 12, baseValue: 1, adjacentTo: ["Eastern Urza", "Twilight", "Nebulith"] },
  { name: "Cosmora", continent: "Urza", mapX: 62, mapY: 22, baseValue: 1, adjacentTo: ["Starfall", "Solador", "Azissa"] },
  { name: "Voidreach", continent: "Urza", mapX: 85, mapY: 35, baseValue: 1, adjacentTo: ["Glendara", "Eclipsia", "Nightfall"] },
  { name: "Stellarion", continent: "Urza", mapX: 76, mapY: 38, baseValue: 1, adjacentTo: ["Glendara", "Voidreach", "Druhm"] },
  { name: "Lunafall", continent: "Urza", mapX: 68, mapY: 35, baseValue: 1, adjacentTo: ["Solador", "Glendara", "Stellarion"] },
  { name: "Skyreach", continent: "Urza", mapX: 82, mapY: 3, baseValue: 1, adjacentTo: ["Celestia", "Lunador", "Nebulith"] },
  { name: "Northstar", continent: "Urza", mapX: 65, mapY: 3, baseValue: 1, adjacentTo: ["Uria", "Celestia"] },
  { name: "Horizon", continent: "Urza", mapX: 94, mapY: 32, baseValue: 1, adjacentTo: ["Eclipsia", "Twilight", "Astralis"] },
  { name: "Dawnbreak", continent: "Urza", mapX: 60, mapY: 10, baseValue: 1, adjacentTo: ["Northstar", "Uria", "Starfall"] },

  // ============================================
  // ARILLIA (Central-East - Green) - 25 territories
  // ============================================
  { name: "Myridia", continent: "Arillia", mapX: 58, mapY: 42, baseValue: 2, adjacentTo: ["Shajera", "Dreadmarch", "Inghal"] },
  { name: "Dreadmarch", continent: "Arillia", mapX: 65, mapY: 48, baseValue: 1, adjacentTo: ["Shajera", "Myridia", "Inghal", "Druhm"] },
  { name: "Inghal", continent: "Arillia", mapX: 55, mapY: 52, baseValue: 1, adjacentTo: ["Myridia", "Dreadmarch", "Western Arillia"] },
  { name: "Western Arillia", continent: "Arillia", mapX: 50, mapY: 58, baseValue: 1, adjacentTo: ["Inghal", "Southern Arillia", "Agashar"] },
  { name: "Southern Arillia", continent: "Arillia", mapX: 60, mapY: 72, baseValue: 2, adjacentTo: ["Western Arillia", "Aroya", "Western Algos"] },
  { name: "Druhm", continent: "Arillia", mapX: 78, mapY: 48, baseValue: 1, adjacentTo: ["Glendara", "Dreadmarch", "Aroya", "Stellarion"] },
  { name: "Aroya", continent: "Arillia", mapX: 75, mapY: 58, baseValue: 2, adjacentTo: ["Druhm", "Southern Arillia", "Azure Kingdom"] },
  { name: "Azure Kingdom", continent: "Arillia", mapX: 92, mapY: 55, baseValue: 3, adjacentTo: ["Aroya", "Boria", "Horizon"] },
  { name: "Verdantia", continent: "Arillia", mapX: 52, mapY: 45, baseValue: 1, adjacentTo: ["Myridia", "Inghal", "Shajera"] },
  { name: "Emeraldale", continent: "Arillia", mapX: 62, mapY: 55, baseValue: 1, adjacentTo: ["Dreadmarch", "Inghal", "Aroya"] },
  { name: "Fernhollow", continent: "Arillia", mapX: 70, mapY: 52, baseValue: 1, adjacentTo: ["Dreadmarch", "Druhm", "Emeraldale"] },
  { name: "Mosswick", continent: "Arillia", mapX: 55, mapY: 65, baseValue: 1, adjacentTo: ["Western Arillia", "Southern Arillia", "Inghal"] },
  { name: "Ivywood", continent: "Arillia", mapX: 68, mapY: 62, baseValue: 1, adjacentTo: ["Aroya", "Emeraldale", "Fernhollow"] },
  { name: "Leafshade", continent: "Arillia", mapX: 82, mapY: 52, baseValue: 1, adjacentTo: ["Druhm", "Azure Kingdom", "Aroya"] },
  { name: "Bramblewood", continent: "Arillia", mapX: 48, mapY: 50, baseValue: 1, adjacentTo: ["Verdantia", "Inghal", "Western Arillia"] },
  { name: "Vineridge", continent: "Arillia", mapX: 72, mapY: 65, baseValue: 1, adjacentTo: ["Aroya", "Ivywood", "Southern Arillia"] },
  { name: "Thorngate", continent: "Arillia", mapX: 85, mapY: 60, baseValue: 1, adjacentTo: ["Azure Kingdom", "Leafshade", "Aroya"] },
  { name: "Willowdale", continent: "Arillia", mapX: 58, mapY: 38, baseValue: 1, adjacentTo: ["Myridia", "Verdantia", "Shajera"] },
  { name: "Greenholm", continent: "Arillia", mapX: 65, mapY: 68, baseValue: 1, adjacentTo: ["Southern Arillia", "Vineridge", "Ivywood"] },
  { name: "Sylvana", continent: "Arillia", mapX: 78, mapY: 42, baseValue: 1, adjacentTo: ["Druhm", "Dreadmarch", "Fernhollow"] },
  { name: "Groveheart", continent: "Arillia", mapX: 52, mapY: 72, baseValue: 1, adjacentTo: ["Western Arillia", "Mosswick", "Southern Arillia"] },
  { name: "Timberland", continent: "Arillia", mapX: 88, mapY: 48, baseValue: 1, adjacentTo: ["Azure Kingdom", "Leafshade", "Horizon"] },
  { name: "Fernwick", continent: "Arillia", mapX: 45, mapY: 55, baseValue: 1, adjacentTo: ["Bramblewood", "Western Arillia", "Agashar"] },
  { name: "Deeproot", continent: "Arillia", mapX: 80, mapY: 68, baseValue: 1, adjacentTo: ["Aroya", "Thorngate", "Vineridge"] },
  { name: "Canopyreach", continent: "Arillia", mapX: 56, mapY: 78, baseValue: 1, adjacentTo: ["Southern Arillia", "Groveheart", "Western Algos"] },

  // ============================================
  // ARLAS (South-Central - Brown) - 25 territories
  // ============================================
  { name: "Northern Arlas", continent: "Arlas", mapX: 28, mapY: 58, baseValue: 1, adjacentTo: ["Terrafen", "Hagros", "Arlas Barrens"] },
  { name: "Hagros", continent: "Arlas", mapX: 38, mapY: 58, baseValue: 2, adjacentTo: ["Northern Arlas", "Arlas Barrens", "Agashar"] },
  { name: "Arlas Barrens", continent: "Arlas", mapX: 32, mapY: 68, baseValue: 1, adjacentTo: ["Northern Arlas", "Hagros", "Zeish", "Agashar"] },
  { name: "Agashar", continent: "Arlas", mapX: 42, mapY: 68, baseValue: 1, adjacentTo: ["Hagros", "Arlas Barrens", "Southern Arlas", "Western Arillia", "Fernwick"] },
  { name: "Zeish", continent: "Arlas", mapX: 28, mapY: 80, baseValue: 1, adjacentTo: ["Arlas Barrens", "Southern Arlas"] },
  { name: "Southern Arlas", continent: "Arlas", mapX: 40, mapY: 82, baseValue: 2, adjacentTo: ["Arlas Barrens", "Agashar", "Zeish", "Western Algos"] },
  { name: "Dustholm", continent: "Arlas", mapX: 25, mapY: 65, baseValue: 1, adjacentTo: ["Northern Arlas", "Arlas Barrens", "Terrafen"] },
  { name: "Sandriff", continent: "Arlas", mapX: 35, mapY: 75, baseValue: 1, adjacentTo: ["Arlas Barrens", "Zeish", "Southern Arlas"] },
  { name: "Dunewatch", continent: "Arlas", mapX: 45, mapY: 75, baseValue: 1, adjacentTo: ["Agashar", "Southern Arlas", "Oasisdale"] },
  { name: "Scorchland", continent: "Arlas", mapX: 22, mapY: 72, baseValue: 1, adjacentTo: ["Dustholm", "Arlas Barrens", "Zeish"] },
  { name: "Emberstone", continent: "Arlas", mapX: 30, mapY: 62, baseValue: 1, adjacentTo: ["Northern Arlas", "Dustholm", "Arlas Barrens"] },
  { name: "Sunscorch", continent: "Arlas", mapX: 48, mapY: 62, baseValue: 1, adjacentTo: ["Hagros", "Agashar", "Fernwick"] },
  { name: "Oasisdale", continent: "Arlas", mapX: 50, mapY: 78, baseValue: 2, adjacentTo: ["Agashar", "Southern Arlas", "Dunewatch", "Canopyreach"] },
  { name: "Drymouth", continent: "Arlas", mapX: 20, mapY: 80, baseValue: 1, adjacentTo: ["Zeish", "Scorchland"] },
  { name: "Sandstorm", continent: "Arlas", mapX: 36, mapY: 85, baseValue: 1, adjacentTo: ["Zeish", "Southern Arlas", "Sandriff"] },
  { name: "Mirage", continent: "Arlas", mapX: 42, mapY: 55, baseValue: 1, adjacentTo: ["Hagros", "Sunscorch", "Northern Arlas"] },
  { name: "Wasteland", continent: "Arlas", mapX: 25, mapY: 55, baseValue: 1, adjacentTo: ["Northern Arlas", "Terrafen", "Emberstone"] },
  { name: "Ashfall", continent: "Arlas", mapX: 18, mapY: 68, baseValue: 1, adjacentTo: ["Dustholm", "Scorchland", "Wasteland"] },
  { name: "Cragmoor", continent: "Arlas", mapX: 32, mapY: 55, baseValue: 1, adjacentTo: ["Northern Arlas", "Hagros", "Mirage"] },
  { name: "Thornbarren", continent: "Arlas", mapX: 46, mapY: 85, baseValue: 1, adjacentTo: ["Southern Arlas", "Oasisdale", "Dunewatch"] },
  { name: "Sunhaven", continent: "Arlas", mapX: 15, mapY: 75, baseValue: 1, adjacentTo: ["Ashfall", "Scorchland", "Drymouth"] },
  { name: "Ridgefall", continent: "Arlas", mapX: 38, mapY: 52, baseValue: 1, adjacentTo: ["Hagros", "Cragmoor", "Ssizara"] },
  { name: "Dustwind", continent: "Arlas", mapX: 28, mapY: 88, baseValue: 1, adjacentTo: ["Zeish", "Sandstorm", "Drymouth"] },
  { name: "Barrensgate", continent: "Arlas", mapX: 52, mapY: 88, baseValue: 1, adjacentTo: ["Oasisdale", "Thornbarren", "Southern Arlas"] },
  { name: "Copperhold", continent: "Arlas", mapX: 12, mapY: 65, baseValue: 1, adjacentTo: ["Kingdom of Sun", "Wasteland", "Ashfall"] },

  // ============================================
  // ALGOS (Southeast - Purple) - 25 territories
  // ============================================
  { name: "Boria", continent: "Algos", mapX: 95, mapY: 62, baseValue: 2, adjacentTo: ["Azure Kingdom", "Eastern Algos"] },
  { name: "Eastern Algos", continent: "Algos", mapX: 92, mapY: 75, baseValue: 1, adjacentTo: ["Boria", "Western Algos"] },
  { name: "Western Algos", continent: "Algos", mapX: 68, mapY: 82, baseValue: 2, adjacentTo: ["Southern Arillia", "Eastern Algos", "Southern Arlas", "Canopyreach"] },
  { name: "Voidheart", continent: "Algos", mapX: 88, mapY: 68, baseValue: 1, adjacentTo: ["Boria", "Eastern Algos", "Deeproot"] },
  { name: "Shadowmere", continent: "Algos", mapX: 80, mapY: 78, baseValue: 1, adjacentTo: ["Eastern Algos", "Western Algos", "Voidheart"] },
  { name: "Darkhollow", continent: "Algos", mapX: 75, mapY: 88, baseValue: 1, adjacentTo: ["Western Algos", "Shadowmere"] },
  { name: "Netherstorm", continent: "Algos", mapX: 85, mapY: 85, baseValue: 2, adjacentTo: ["Eastern Algos", "Shadowmere", "Darkhollow"] },
  { name: "Grimreach", continent: "Algos", mapX: 92, mapY: 82, baseValue: 1, adjacentTo: ["Eastern Algos", "Netherstorm", "Voidheart"] },
  { name: "Duskland", continent: "Algos", mapX: 70, mapY: 75, baseValue: 1, adjacentTo: ["Western Algos", "Shadowmere", "Greenholm"] },
  { name: "Obsidian", continent: "Algos", mapX: 98, mapY: 70, baseValue: 1, adjacentTo: ["Boria", "Voidheart", "Grimreach"] },
  { name: "Nightmare", continent: "Algos", mapX: 82, mapY: 72, baseValue: 1, adjacentTo: ["Voidheart", "Shadowmere", "Deeproot"] },
  { name: "Abyssal", continent: "Algos", mapX: 78, mapY: 82, baseValue: 1, adjacentTo: ["Shadowmere", "Darkhollow", "Duskland"] },
  { name: "Phantom", continent: "Algos", mapX: 88, mapY: 92, baseValue: 1, adjacentTo: ["Netherstorm", "Darkhollow", "Grimreach"] },
  { name: "Wraithland", continent: "Algos", mapX: 65, mapY: 88, baseValue: 1, adjacentTo: ["Western Algos", "Darkhollow", "Duskland"] },
  { name: "Spectra", continent: "Algos", mapX: 95, mapY: 88, baseValue: 1, adjacentTo: ["Grimreach", "Phantom", "Obsidian"] },
  { name: "Gloomhaven", continent: "Algos", mapX: 72, mapY: 68, baseValue: 1, adjacentTo: ["Duskland", "Nightmare", "Deeproot"] },
  { name: "Torment", continent: "Algos", mapX: 85, mapY: 62, baseValue: 1, adjacentTo: ["Azure Kingdom", "Voidheart", "Thorngate"] },
  { name: "Despair", continent: "Algos", mapX: 60, mapY: 85, baseValue: 1, adjacentTo: ["Western Algos", "Wraithland", "Canopyreach"] },
  { name: "Ashenmoor", continent: "Algos", mapX: 80, mapY: 90, baseValue: 1, adjacentTo: ["Netherstorm", "Phantom", "Abyssal"] },
  { name: "Soulrend", continent: "Algos", mapX: 90, mapY: 78, baseValue: 1, adjacentTo: ["Grimreach", "Voidheart", "Nightmare"] },
  { name: "Hexwood", continent: "Algos", mapX: 68, mapY: 92, baseValue: 1, adjacentTo: ["Darkhollow", "Wraithland", "Abyssal"] },
  { name: "Cursefall", continent: "Algos", mapX: 75, mapY: 95, baseValue: 1, adjacentTo: ["Darkhollow", "Hexwood", "Phantom"] },
  { name: "Blightmoor", continent: "Algos", mapX: 62, mapY: 78, baseValue: 1, adjacentTo: ["Western Algos", "Duskland", "Despair"] },
  { name: "Witchwood", continent: "Algos", mapX: 58, mapY: 92, baseValue: 1, adjacentTo: ["Despair", "Wraithland", "Hexwood"] },
  { name: "Malefic", continent: "Algos", mapX: 98, mapY: 85, baseValue: 1, adjacentTo: ["Obsidian", "Spectra", "Grimreach"] },
];

// Get continent color for a territory
export function getContinentColor(territoryName: string): string {
  const territory = TERRITORIES.find(t => t.name === territoryName);
  if (!territory) return "#9CA3AF";
  const continent = CONTINENTS.find(c => c.name === territory.continent);
  return continent?.color || "#9CA3AF";
}

// Get continent by name
export function getContinent(name: string): ContinentConfig | undefined {
  return CONTINENTS.find(c => c.name === name);
}
