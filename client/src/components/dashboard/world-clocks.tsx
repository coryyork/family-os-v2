import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Clock, Plus, X, Globe, Search } from "lucide-react";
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
  country: string;
  uniqueKey: string;
}

// Comprehensive city database with unique keys and countries for disambiguation
const worldCities: CityOption[] = [
  // Major cities and capitals
  { name: "New York", timezone: "America/New_York", country: "USA", uniqueKey: "new-york-usa" },
  { name: "London", timezone: "Europe/London", country: "UK", uniqueKey: "london-uk" },
  { name: "Tokyo", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "tokyo-japan" },
  { name: "Paris", timezone: "Europe/Paris", country: "France", uniqueKey: "paris-france" },
  { name: "Sydney", timezone: "Australia/Sydney", country: "Australia", uniqueKey: "sydney-australia" },
  { name: "Dubai", timezone: "Asia/Dubai", country: "UAE", uniqueKey: "dubai-uae" },
  { name: "Singapore", timezone: "Asia/Singapore", country: "Singapore", uniqueKey: "singapore-singapore" },
  { name: "Los Angeles", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "los-angeles-usa" },
  { name: "Mumbai", timezone: "Asia/Kolkata", country: "India", uniqueKey: "mumbai-india" },
  { name: "Berlin", timezone: "Europe/Berlin", country: "Germany", uniqueKey: "berlin-germany" },
  { name: "Hong Kong", timezone: "Asia/Hong_Kong", country: "Hong Kong", uniqueKey: "hong-kong-hk" },
  { name: "Toronto", timezone: "America/Toronto", country: "Canada", uniqueKey: "toronto-canada" },
  { name: "Moscow", timezone: "Europe/Moscow", country: "Russia", uniqueKey: "moscow-russia" },
  { name: "Beijing", timezone: "Asia/Shanghai", country: "China", uniqueKey: "beijing-china" },
  { name: "São Paulo", timezone: "America/Sao_Paulo", country: "Brazil", uniqueKey: "sao-paulo-brazil" },
  
  // US Cities - West Coast (Pacific Time)
  { name: "San Diego", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "san-diego-usa" },
  { name: "San Francisco", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "san-francisco-usa" },
  { name: "Oakland", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "oakland-usa" },
  { name: "San Jose", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "san-jose-usa" },
  { name: "Sacramento", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "sacramento-usa" },
  { name: "Fresno", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "fresno-usa" },
  { name: "Long Beach", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "long-beach-usa" },
  { name: "Anaheim", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "anaheim-usa" },
  { name: "Santa Barbara", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "santa-barbara-usa" },
  { name: "Santa Monica", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "santa-monica-usa" },
  { name: "Pasadena", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "pasadena-usa" },
  { name: "Seattle", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "seattle-usa" },
  { name: "Portland", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "portland-or-usa" },
  { name: "Spokane", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "spokane-usa" },
  { name: "Tacoma", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "tacoma-usa" },
  { name: "Eugene", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "eugene-usa" },
  { name: "Salem", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "salem-or-usa" },
  { name: "Las Vegas", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "las-vegas-usa" },
  { name: "Reno", timezone: "America/Los_Angeles", country: "USA", uniqueKey: "reno-usa" },
  
  // US Cities - Mountain Time
  { name: "Denver", timezone: "America/Denver", country: "USA", uniqueKey: "denver-usa" },
  { name: "Colorado Springs", timezone: "America/Denver", country: "USA", uniqueKey: "colorado-springs-usa" },
  { name: "Boulder", timezone: "America/Denver", country: "USA", uniqueKey: "boulder-usa" },
  { name: "Salt Lake City", timezone: "America/Denver", country: "USA", uniqueKey: "salt-lake-city-usa" },
  { name: "Provo", timezone: "America/Denver", country: "USA", uniqueKey: "provo-usa" },
  { name: "Boise", timezone: "America/Boise", country: "USA", uniqueKey: "boise-usa" },
  { name: "Albuquerque", timezone: "America/Denver", country: "USA", uniqueKey: "albuquerque-usa" },
  { name: "Santa Fe", timezone: "America/Denver", country: "USA", uniqueKey: "santa-fe-usa" },
  { name: "Billings", timezone: "America/Denver", country: "USA", uniqueKey: "billings-usa" },
  { name: "Missoula", timezone: "America/Denver", country: "USA", uniqueKey: "missoula-usa" },
  { name: "Cheyenne", timezone: "America/Denver", country: "USA", uniqueKey: "cheyenne-usa" },
  { name: "Casper", timezone: "America/Denver", country: "USA", uniqueKey: "casper-usa" },
  
  // US Cities - Arizona (No DST)
  { name: "Phoenix", timezone: "America/Phoenix", country: "USA", uniqueKey: "phoenix-usa" },
  { name: "Tucson", timezone: "America/Phoenix", country: "USA", uniqueKey: "tucson-usa" },
  { name: "Mesa", timezone: "America/Phoenix", country: "USA", uniqueKey: "mesa-usa" },
  { name: "Scottsdale", timezone: "America/Phoenix", country: "USA", uniqueKey: "scottsdale-usa" },
  { name: "Flagstaff", timezone: "America/Phoenix", country: "USA", uniqueKey: "flagstaff-usa" },
  
  // US Cities - Central Time
  { name: "Chicago", timezone: "America/Chicago", country: "USA", uniqueKey: "chicago-usa" },
  { name: "Houston", timezone: "America/Chicago", country: "USA", uniqueKey: "houston-usa" },
  { name: "Dallas", timezone: "America/Chicago", country: "USA", uniqueKey: "dallas-usa" },
  { name: "San Antonio", timezone: "America/Chicago", country: "USA", uniqueKey: "san-antonio-usa" },
  { name: "Austin", timezone: "America/Chicago", country: "USA", uniqueKey: "austin-usa" },
  { name: "Fort Worth", timezone: "America/Chicago", country: "USA", uniqueKey: "fort-worth-usa" },
  { name: "El Paso", timezone: "America/Denver", country: "USA", uniqueKey: "el-paso-usa" },
  { name: "Arlington", timezone: "America/Chicago", country: "USA", uniqueKey: "arlington-tx-usa" },
  { name: "Corpus Christi", timezone: "America/Chicago", country: "USA", uniqueKey: "corpus-christi-usa" },
  { name: "Plano", timezone: "America/Chicago", country: "USA", uniqueKey: "plano-usa" },
  { name: "Lubbock", timezone: "America/Chicago", country: "USA", uniqueKey: "lubbock-usa" },
  { name: "Little Rock", timezone: "America/Chicago", country: "USA", uniqueKey: "little-rock-usa" },
  { name: "Fayetteville", timezone: "America/Chicago", country: "USA", uniqueKey: "fayetteville-ar-usa" },
  { name: "Fort Smith", timezone: "America/Chicago", country: "USA", uniqueKey: "fort-smith-usa" },
  { name: "Hot Springs", timezone: "America/Chicago", country: "USA", uniqueKey: "hot-springs-usa" },
  { name: "Conway", timezone: "America/Chicago", country: "USA", uniqueKey: "conway-usa" },
  { name: "North Little Rock", timezone: "America/Chicago", country: "USA", uniqueKey: "north-little-rock-usa" },
  { name: "Milwaukee", timezone: "America/Chicago", country: "USA", uniqueKey: "milwaukee-usa" },
  { name: "Madison", timezone: "America/Chicago", country: "USA", uniqueKey: "madison-wi-usa" },
  { name: "Green Bay", timezone: "America/Chicago", country: "USA", uniqueKey: "green-bay-usa" },
  { name: "Minneapolis", timezone: "America/Chicago", country: "USA", uniqueKey: "minneapolis-usa" },
  { name: "Saint Paul", timezone: "America/Chicago", country: "USA", uniqueKey: "saint-paul-usa" },
  { name: "Kansas City", timezone: "America/Chicago", country: "USA", uniqueKey: "kansas-city-mo-usa" },
  { name: "St. Louis", timezone: "America/Chicago", country: "USA", uniqueKey: "st-louis-usa" },
  { name: "Springfield", timezone: "America/Chicago", country: "USA", uniqueKey: "springfield-mo-usa" },
  { name: "Columbia", timezone: "America/Chicago", country: "USA", uniqueKey: "columbia-mo-usa" },
  { name: "New Orleans", timezone: "America/Chicago", country: "USA", uniqueKey: "new-orleans-usa" },
  { name: "Baton Rouge", timezone: "America/Chicago", country: "USA", uniqueKey: "baton-rouge-usa" },
  { name: "Shreveport", timezone: "America/Chicago", country: "USA", uniqueKey: "shreveport-usa" },
  { name: "Nashville", timezone: "America/Chicago", country: "USA", uniqueKey: "nashville-usa" },
  { name: "Memphis", timezone: "America/Chicago", country: "USA", uniqueKey: "memphis-usa" },
  { name: "Knoxville", timezone: "America/New_York", country: "USA", uniqueKey: "knoxville-usa" },
  { name: "Chattanooga", timezone: "America/New_York", country: "USA", uniqueKey: "chattanooga-usa" },
  
  // US Cities - Eastern Time
  { name: "Brooklyn", timezone: "America/New_York", country: "USA", uniqueKey: "brooklyn-usa" },
  { name: "Queens", timezone: "America/New_York", country: "USA", uniqueKey: "queens-usa" },
  { name: "Manhattan", timezone: "America/New_York", country: "USA", uniqueKey: "manhattan-usa" },
  { name: "Bronx", timezone: "America/New_York", country: "USA", uniqueKey: "bronx-usa" },
  { name: "Staten Island", timezone: "America/New_York", country: "USA", uniqueKey: "staten-island-usa" },
  { name: "Buffalo", timezone: "America/New_York", country: "USA", uniqueKey: "buffalo-usa" },
  { name: "Rochester", timezone: "America/New_York", country: "USA", uniqueKey: "rochester-ny-usa" },
  { name: "Yonkers", timezone: "America/New_York", country: "USA", uniqueKey: "yonkers-usa" },
  { name: "Syracuse", timezone: "America/New_York", country: "USA", uniqueKey: "syracuse-usa" },
  { name: "Albany", timezone: "America/New_York", country: "USA", uniqueKey: "albany-ny-usa" },
  { name: "Boston", timezone: "America/New_York", country: "USA", uniqueKey: "boston-usa" },
  { name: "Worcester", timezone: "America/New_York", country: "USA", uniqueKey: "worcester-usa" },
  { name: "Springfield", timezone: "America/New_York", country: "USA", uniqueKey: "springfield-ma-usa" },
  { name: "Lowell", timezone: "America/New_York", country: "USA", uniqueKey: "lowell-usa" },
  { name: "Cambridge", timezone: "America/New_York", country: "USA", uniqueKey: "cambridge-ma-usa" },
  { name: "Miami", timezone: "America/New_York", country: "USA", uniqueKey: "miami-usa" },
  { name: "Jacksonville", timezone: "America/New_York", country: "USA", uniqueKey: "jacksonville-usa" },
  { name: "Tampa", timezone: "America/New_York", country: "USA", uniqueKey: "tampa-usa" },
  { name: "Orlando", timezone: "America/New_York", country: "USA", uniqueKey: "orlando-usa" },
  { name: "St. Petersburg", timezone: "America/New_York", country: "USA", uniqueKey: "st-petersburg-usa" },
  { name: "Tallahassee", timezone: "America/New_York", country: "USA", uniqueKey: "tallahassee-usa" },
  { name: "Fort Lauderdale", timezone: "America/New_York", country: "USA", uniqueKey: "fort-lauderdale-usa" },
  { name: "Gainesville", timezone: "America/New_York", country: "USA", uniqueKey: "gainesville-usa" },
  { name: "West Palm Beach", timezone: "America/New_York", country: "USA", uniqueKey: "west-palm-beach-usa" },
  { name: "Atlanta", timezone: "America/New_York", country: "USA", uniqueKey: "atlanta-usa" },
  { name: "Savannah", timezone: "America/New_York", country: "USA", uniqueKey: "savannah-usa" },
  { name: "Augusta", timezone: "America/New_York", country: "USA", uniqueKey: "augusta-ga-usa" },
  { name: "Columbus", timezone: "America/New_York", country: "USA", uniqueKey: "columbus-ga-usa" },
  { name: "Charlotte", timezone: "America/New_York", country: "USA", uniqueKey: "charlotte-usa" },
  { name: "Raleigh", timezone: "America/New_York", country: "USA", uniqueKey: "raleigh-usa" },
  { name: "Durham", timezone: "America/New_York", country: "USA", uniqueKey: "durham-usa" },
  { name: "Greensboro", timezone: "America/New_York", country: "USA", uniqueKey: "greensboro-usa" },
  { name: "Winston-Salem", timezone: "America/New_York", country: "USA", uniqueKey: "winston-salem-usa" },
  { name: "Asheville", timezone: "America/New_York", country: "USA", uniqueKey: "asheville-usa" },
  { name: "Charleston", timezone: "America/New_York", country: "USA", uniqueKey: "charleston-sc-usa" },
  { name: "Columbia", timezone: "America/New_York", country: "USA", uniqueKey: "columbia-sc-usa" },
  { name: "Richmond", timezone: "America/New_York", country: "USA", uniqueKey: "richmond-va-usa" },
  { name: "Virginia Beach", timezone: "America/New_York", country: "USA", uniqueKey: "virginia-beach-usa" },
  { name: "Norfolk", timezone: "America/New_York", country: "USA", uniqueKey: "norfolk-usa" },
  { name: "Washington DC", timezone: "America/New_York", country: "USA", uniqueKey: "washington-dc-usa" },
  { name: "Baltimore", timezone: "America/New_York", country: "USA", uniqueKey: "baltimore-usa" },
  { name: "Annapolis", timezone: "America/New_York", country: "USA", uniqueKey: "annapolis-usa" },
  { name: "Philadelphia", timezone: "America/New_York", country: "USA", uniqueKey: "philadelphia-usa" },
  { name: "Pittsburgh", timezone: "America/New_York", country: "USA", uniqueKey: "pittsburgh-usa" },
  { name: "Harrisburg", timezone: "America/New_York", country: "USA", uniqueKey: "harrisburg-usa" },
  { name: "Scranton", timezone: "America/New_York", country: "USA", uniqueKey: "scranton-usa" },
  { name: "Erie", timezone: "America/New_York", country: "USA", uniqueKey: "erie-usa" },
  { name: "Reading", timezone: "America/New_York", country: "USA", uniqueKey: "reading-usa" },
  { name: "Allentown", timezone: "America/New_York", country: "USA", uniqueKey: "allentown-usa" },
  { name: "Bethlehem", timezone: "America/New_York", country: "USA", uniqueKey: "bethlehem-usa" },
  { name: "Lancaster", timezone: "America/New_York", country: "USA", uniqueKey: "lancaster-usa" },
  { name: "York", timezone: "America/New_York", country: "USA", uniqueKey: "york-usa" },
  
  // Canada
  { name: "Vancouver", timezone: "America/Vancouver", country: "Canada", uniqueKey: "vancouver-canada" },
  { name: "Montreal", timezone: "America/Montreal", country: "Canada", uniqueKey: "montreal-canada" },
  { name: "Calgary", timezone: "America/Edmonton", country: "Canada", uniqueKey: "calgary-canada" },
  { name: "Ottawa", timezone: "America/Toronto", country: "Canada", uniqueKey: "ottawa-canada" },
  { name: "Edmonton", timezone: "America/Edmonton", country: "Canada", uniqueKey: "edmonton-canada" },
  { name: "Mississauga", timezone: "America/Toronto", country: "Canada", uniqueKey: "mississauga-canada" },
  { name: "Winnipeg", timezone: "America/Winnipeg", country: "Canada", uniqueKey: "winnipeg-canada" },
  { name: "Quebec City", timezone: "America/Montreal", country: "Canada", uniqueKey: "quebec-city-canada" },
  { name: "Hamilton", timezone: "America/Toronto", country: "Canada", uniqueKey: "hamilton-canada" },
  { name: "Brampton", timezone: "America/Toronto", country: "Canada", uniqueKey: "brampton-canada" },
  { name: "Surrey", timezone: "America/Vancouver", country: "Canada", uniqueKey: "surrey-canada" },
  { name: "Laval", timezone: "America/Montreal", country: "Canada", uniqueKey: "laval-canada" },
  { name: "Halifax", timezone: "America/Halifax", country: "Canada", uniqueKey: "halifax-canada" },
  { name: "London", timezone: "America/Toronto", country: "Canada", uniqueKey: "london-canada" },
  { name: "Markham", timezone: "America/Toronto", country: "Canada", uniqueKey: "markham-canada" },
  { name: "Vaughan", timezone: "America/Toronto", country: "Canada", uniqueKey: "vaughan-canada" },
  { name: "Gatineau", timezone: "America/Montreal", country: "Canada", uniqueKey: "gatineau-canada" },
  { name: "Longueuil", timezone: "America/Montreal", country: "Canada", uniqueKey: "longueuil-canada" },
  { name: "Burnaby", timezone: "America/Vancouver", country: "Canada", uniqueKey: "burnaby-canada" },
  { name: "Saskatoon", timezone: "America/Regina", country: "Canada", uniqueKey: "saskatoon-canada" },
  { name: "Kitchener", timezone: "America/Toronto", country: "Canada", uniqueKey: "kitchener-canada" },
  { name: "Windsor", timezone: "America/Toronto", country: "Canada", uniqueKey: "windsor-canada" },
  { name: "Regina", timezone: "America/Regina", country: "Canada", uniqueKey: "regina-canada" },
  { name: "Richmond", timezone: "America/Vancouver", country: "Canada", uniqueKey: "richmond-canada" },
  { name: "Richmond Hill", timezone: "America/Toronto", country: "Canada", uniqueKey: "richmond-hill-canada" },
  { name: "Oakville", timezone: "America/Toronto", country: "Canada", uniqueKey: "oakville-canada" },
  { name: "Burlington", timezone: "America/Toronto", country: "Canada", uniqueKey: "burlington-canada" },
  
  // Mexico
  { name: "Mexico City", timezone: "America/Mexico_City", country: "Mexico", uniqueKey: "mexico-city-mexico" },
  { name: "Guadalajara", timezone: "America/Mexico_City", country: "Mexico", uniqueKey: "guadalajara-mexico" },
  { name: "Tijuana", timezone: "America/Tijuana", country: "Mexico", uniqueKey: "tijuana-mexico" },
  { name: "Monterrey", timezone: "America/Monterrey", country: "Mexico", uniqueKey: "monterrey-mexico" },
  { name: "Puebla", timezone: "America/Mexico_City", country: "Mexico", uniqueKey: "puebla-mexico" },
  { name: "Cancun", timezone: "America/Cancun", country: "Mexico", uniqueKey: "cancun-mexico" },
  { name: "Merida", timezone: "America/Merida", country: "Mexico", uniqueKey: "merida-mexico" },
  
  // South America
  { name: "Buenos Aires", timezone: "America/Argentina/Buenos_Aires", country: "Argentina", uniqueKey: "buenos-aires-argentina" },
  { name: "Rio de Janeiro", timezone: "America/Sao_Paulo", country: "Brazil", uniqueKey: "rio-de-janeiro-brazil" },
  { name: "Lima", timezone: "America/Lima", country: "Peru", uniqueKey: "lima-peru" },
  { name: "Bogotá", timezone: "America/Bogota", country: "Colombia", uniqueKey: "bogota-colombia" },
  { name: "Santiago", timezone: "America/Santiago", country: "Chile", uniqueKey: "santiago-chile" },
  { name: "Caracas", timezone: "America/Caracas", country: "Venezuela", uniqueKey: "caracas-venezuela" },
  { name: "Montevideo", timezone: "America/Montevideo", country: "Uruguay", uniqueKey: "montevideo-uruguay" },
  { name: "Quito", timezone: "America/Guayaquil", country: "Ecuador", uniqueKey: "quito-ecuador" },
  { name: "La Paz", timezone: "America/La_Paz", country: "Bolivia", uniqueKey: "la-paz-bolivia" },
  { name: "Asunción", timezone: "America/Asuncion", country: "Paraguay", uniqueKey: "asuncion-paraguay" },
  
  // Europe
  { name: "Madrid", timezone: "Europe/Madrid", country: "Spain", uniqueKey: "madrid-spain" },
  { name: "Rome", timezone: "Europe/Rome", country: "Italy", uniqueKey: "rome-italy" },
  { name: "Amsterdam", timezone: "Europe/Amsterdam", country: "Netherlands", uniqueKey: "amsterdam-netherlands" },
  { name: "Vienna", timezone: "Europe/Vienna", country: "Austria", uniqueKey: "vienna-austria" },
  { name: "Brussels", timezone: "Europe/Brussels", country: "Belgium", uniqueKey: "brussels-belgium" },
  { name: "Zurich", timezone: "Europe/Zurich", country: "Switzerland", uniqueKey: "zurich-switzerland" },
  { name: "Stockholm", timezone: "Europe/Stockholm", country: "Sweden", uniqueKey: "stockholm-sweden" },
  { name: "Copenhagen", timezone: "Europe/Copenhagen", country: "Denmark", uniqueKey: "copenhagen-denmark" },
  { name: "Oslo", timezone: "Europe/Oslo", country: "Norway", uniqueKey: "oslo-norway" },
  { name: "Helsinki", timezone: "Europe/Helsinki", country: "Finland", uniqueKey: "helsinki-finland" },
  { name: "Warsaw", timezone: "Europe/Warsaw", country: "Poland", uniqueKey: "warsaw-poland" },
  { name: "Prague", timezone: "Europe/Prague", country: "Czech Republic", uniqueKey: "prague-czech" },
  { name: "Budapest", timezone: "Europe/Budapest", country: "Hungary", uniqueKey: "budapest-hungary" },
  { name: "Athens", timezone: "Europe/Athens", country: "Greece", uniqueKey: "athens-greece" },
  { name: "Lisbon", timezone: "Europe/Lisbon", country: "Portugal", uniqueKey: "lisbon-portugal" },
  { name: "Dublin", timezone: "Europe/Dublin", country: "Ireland", uniqueKey: "dublin-ireland" },
  { name: "Edinburgh", timezone: "Europe/London", country: "UK", uniqueKey: "edinburgh-uk" },
  { name: "Manchester", timezone: "Europe/London", country: "UK", uniqueKey: "manchester-uk" },
  { name: "Barcelona", timezone: "Europe/Madrid", country: "Spain", uniqueKey: "barcelona-spain" },
  { name: "Milan", timezone: "Europe/Rome", country: "Italy", uniqueKey: "milan-italy" },
  { name: "Munich", timezone: "Europe/Berlin", country: "Germany", uniqueKey: "munich-germany" },
  { name: "Frankfurt", timezone: "Europe/Berlin", country: "Germany", uniqueKey: "frankfurt-germany" },
  { name: "Geneva", timezone: "Europe/Zurich", country: "Switzerland", uniqueKey: "geneva-switzerland" },
  
  // Asia
  { name: "Shanghai", timezone: "Asia/Shanghai", country: "China", uniqueKey: "shanghai-china" },
  { name: "Seoul", timezone: "Asia/Seoul", country: "South Korea", uniqueKey: "seoul-south-korea" },
  { name: "Bangkok", timezone: "Asia/Bangkok", country: "Thailand", uniqueKey: "bangkok-thailand" },
  { name: "Jakarta", timezone: "Asia/Jakarta", country: "Indonesia", uniqueKey: "jakarta-indonesia" },
  { name: "Manila", timezone: "Asia/Manila", country: "Philippines", uniqueKey: "manila-philippines" },
  { name: "Kuala Lumpur", timezone: "Asia/Kuala_Lumpur", country: "Malaysia", uniqueKey: "kuala-lumpur-malaysia" },
  { name: "Ho Chi Minh City", timezone: "Asia/Ho_Chi_Minh", country: "Vietnam", uniqueKey: "ho-chi-minh-vietnam" },
  { name: "Taipei", timezone: "Asia/Taipei", country: "Taiwan", uniqueKey: "taipei-taiwan" },
  { name: "Delhi", timezone: "Asia/Kolkata", country: "India", uniqueKey: "delhi-india" },
  { name: "Bangalore", timezone: "Asia/Kolkata", country: "India", uniqueKey: "bangalore-india" },
  { name: "Chennai", timezone: "Asia/Kolkata", country: "India", uniqueKey: "chennai-india" },
  { name: "Hyderabad", timezone: "Asia/Kolkata", country: "India", uniqueKey: "hyderabad-india" },
  { name: "Pune", timezone: "Asia/Kolkata", country: "India", uniqueKey: "pune-india" },
  { name: "Kolkata", timezone: "Asia/Kolkata", country: "India", uniqueKey: "kolkata-india" },
  { name: "Karachi", timezone: "Asia/Karachi", country: "Pakistan", uniqueKey: "karachi-pakistan" },
  { name: "Lahore", timezone: "Asia/Karachi", country: "Pakistan", uniqueKey: "lahore-pakistan" },
  { name: "Islamabad", timezone: "Asia/Karachi", country: "Pakistan", uniqueKey: "islamabad-pakistan" },
  { name: "Dhaka", timezone: "Asia/Dhaka", country: "Bangladesh", uniqueKey: "dhaka-bangladesh" },
  { name: "Colombo", timezone: "Asia/Colombo", country: "Sri Lanka", uniqueKey: "colombo-sri-lanka" },
  { name: "Kathmandu", timezone: "Asia/Kathmandu", country: "Nepal", uniqueKey: "kathmandu-nepal" },
  { name: "Kabul", timezone: "Asia/Kabul", country: "Afghanistan", uniqueKey: "kabul-afghanistan" },
  { name: "Tehran", timezone: "Asia/Tehran", country: "Iran", uniqueKey: "tehran-iran" },
  { name: "Baghdad", timezone: "Asia/Baghdad", country: "Iraq", uniqueKey: "baghdad-iraq" },
  { name: "Kuwait City", timezone: "Asia/Kuwait", country: "Kuwait", uniqueKey: "kuwait-city-kuwait" },
  { name: "Riyadh", timezone: "Asia/Riyadh", country: "Saudi Arabia", uniqueKey: "riyadh-saudi-arabia" },
  { name: "Doha", timezone: "Asia/Qatar", country: "Qatar", uniqueKey: "doha-qatar" },
  { name: "Abu Dhabi", timezone: "Asia/Dubai", country: "UAE", uniqueKey: "abu-dhabi-uae" },
  { name: "Muscat", timezone: "Asia/Muscat", country: "Oman", uniqueKey: "muscat-oman" },
  { name: "Baku", timezone: "Asia/Baku", country: "Azerbaijan", uniqueKey: "baku-azerbaijan" },
  { name: "Tashkent", timezone: "Asia/Tashkent", country: "Uzbekistan", uniqueKey: "tashkent-uzbekistan" },
  { name: "Almaty", timezone: "Asia/Almaty", country: "Kazakhstan", uniqueKey: "almaty-kazakhstan" },
  { name: "Ulaanbaatar", timezone: "Asia/Ulaanbaatar", country: "Mongolia", uniqueKey: "ulaanbaatar-mongolia" },
  { name: "Pyongyang", timezone: "Asia/Pyongyang", country: "North Korea", uniqueKey: "pyongyang-north-korea" },
  { name: "Osaka", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "osaka-japan" },
  { name: "Kyoto", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "kyoto-japan" },
  { name: "Yokohama", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "yokohama-japan" },
  { name: "Nagoya", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "nagoya-japan" },
  { name: "Sapporo", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "sapporo-japan" },
  { name: "Kobe", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "kobe-japan" },
  { name: "Fukuoka", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "fukuoka-japan" },
  { name: "Hiroshima", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "hiroshima-japan" },
  { name: "Sendai", timezone: "Asia/Tokyo", country: "Japan", uniqueKey: "sendai-japan" },
  
  // Africa
  { name: "Cairo", timezone: "Africa/Cairo", country: "Egypt", uniqueKey: "cairo-egypt" },
  { name: "Lagos", timezone: "Africa/Lagos", country: "Nigeria", uniqueKey: "lagos-nigeria" },
  { name: "Nairobi", timezone: "Africa/Nairobi", country: "Kenya", uniqueKey: "nairobi-kenya" },
  { name: "Johannesburg", timezone: "Africa/Johannesburg", country: "South Africa", uniqueKey: "johannesburg-south-africa" },
  { name: "Cape Town", timezone: "Africa/Johannesburg", country: "South Africa", uniqueKey: "cape-town-south-africa" },
  { name: "Casablanca", timezone: "Africa/Casablanca", country: "Morocco", uniqueKey: "casablanca-morocco" },
  { name: "Tunis", timezone: "Africa/Tunis", country: "Tunisia", uniqueKey: "tunis-tunisia" },
  { name: "Algiers", timezone: "Africa/Algiers", country: "Algeria", uniqueKey: "algiers-algeria" },
  { name: "Addis Ababa", timezone: "Africa/Addis_Ababa", country: "Ethiopia", uniqueKey: "addis-ababa-ethiopia" },
  { name: "Khartoum", timezone: "Africa/Khartoum", country: "Sudan", uniqueKey: "khartoum-sudan" },
  { name: "Kampala", timezone: "Africa/Kampala", country: "Uganda", uniqueKey: "kampala-uganda" },
  { name: "Dar es Salaam", timezone: "Africa/Dar_es_Salaam", country: "Tanzania", uniqueKey: "dar-es-salaam-tanzania" },
  { name: "Kinshasa", timezone: "Africa/Kinshasa", country: "DR Congo", uniqueKey: "kinshasa-dr-congo" },
  { name: "Luanda", timezone: "Africa/Luanda", country: "Angola", uniqueKey: "luanda-angola" },
  { name: "Accra", timezone: "Africa/Accra", country: "Ghana", uniqueKey: "accra-ghana" },
  { name: "Abidjan", timezone: "Africa/Abidjan", country: "Ivory Coast", uniqueKey: "abidjan-ivory-coast" },
  { name: "Dakar", timezone: "Africa/Dakar", country: "Senegal", uniqueKey: "dakar-senegal" },
  
  // Oceania
  { name: "Melbourne", timezone: "Australia/Melbourne", country: "Australia", uniqueKey: "melbourne-australia" },
  { name: "Brisbane", timezone: "Australia/Brisbane", country: "Australia", uniqueKey: "brisbane-australia" },
  { name: "Perth", timezone: "Australia/Perth", country: "Australia", uniqueKey: "perth-australia" },
  { name: "Adelaide", timezone: "Australia/Adelaide", country: "Australia", uniqueKey: "adelaide-australia" },
  { name: "Gold Coast", timezone: "Australia/Brisbane", country: "Australia", uniqueKey: "gold-coast-australia" },
  { name: "Newcastle", timezone: "Australia/Sydney", country: "Australia", uniqueKey: "newcastle-australia" },
  { name: "Canberra", timezone: "Australia/Sydney", country: "Australia", uniqueKey: "canberra-australia" },
  { name: "Hobart", timezone: "Australia/Hobart", country: "Australia", uniqueKey: "hobart-australia" },
  { name: "Darwin", timezone: "Australia/Darwin", country: "Australia", uniqueKey: "darwin-australia" },
  { name: "Auckland", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "auckland-new-zealand" },
  { name: "Wellington", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "wellington-new-zealand" },
  { name: "Christchurch", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "christchurch-new-zealand" },
  { name: "Hamilton", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "hamilton-new-zealand" },
  { name: "Tauranga", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "tauranga-new-zealand" },
  { name: "Dunedin", timezone: "Pacific/Auckland", country: "New Zealand", uniqueKey: "dunedin-new-zealand" },
  { name: "Suva", timezone: "Pacific/Fiji", country: "Fiji", uniqueKey: "suva-fiji" },
  { name: "Port Moresby", timezone: "Pacific/Port_Moresby", country: "Papua New Guinea", uniqueKey: "port-moresby-png" },
  { name: "Honolulu", timezone: "Pacific/Honolulu", country: "USA", uniqueKey: "honolulu-usa" },
];

export default function WorldClocks() {
  const [clocks, setClocks] = useState<WorldClock[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isAddingClock, setIsAddingClock] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Filter cities based on search term with enhanced search
  const filteredCities = worldCities.filter(city => {
    const searchLower = searchTerm.toLowerCase();
    return city.name.toLowerCase().includes(searchLower) ||
           city.country.toLowerCase().includes(searchLower) ||
           city.timezone.toLowerCase().includes(searchLower) ||
           city.name.toLowerCase().startsWith(searchLower);
  }).sort((a, b) => {
    const searchLower = searchTerm.toLowerCase();
    // Prioritize exact matches and starts-with matches
    const aStartsWith = a.name.toLowerCase().startsWith(searchLower);
    const bStartsWith = b.name.toLowerCase().startsWith(searchLower);
    if (aStartsWith && !bStartsWith) return -1;
    if (!aStartsWith && bStartsWith) return 1;
    return a.name.localeCompare(b.name);
  }).slice(0, 15); // Increased limit to show more options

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

  const addClock = async (city: CityOption) => {
    // Check if city already exists
    if (clocks.some(clock => clock.timezone === city.timezone && clock.city === city.name)) {
      setSearchTerm("");
      setShowSuggestions(false);
      setIsAddingClock(false);
      return;
    }

    setIsLoading(true);
    
    try {
      // Verify timezone is valid by making a test API call
      const response = await fetch(`https://worldtimeapi.org/api/timezone/${city.timezone}`);
      if (response.ok) {
        const data = await response.json();
        const date = new Date(data.datetime);
        
        const newClock: WorldClock = {
          id: Date.now().toString(),
          city: city.name,
          timezone: city.timezone,
          time: new Intl.DateTimeFormat('en-US', {
            timeZone: city.timezone,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          }).format(date),
          date: new Intl.DateTimeFormat('en-US', {
            timeZone: city.timezone,
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }).format(date),
        };

        setClocks(prev => [...prev, newClock]);
      } else {
        console.error(`Invalid timezone: ${city.timezone}`);
      }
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
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              placeholder="Search for any city worldwide..."
              className="pl-10 mb-2"
              data-testid="input-city-search"
              disabled={isLoading}
            />
          </div>
          
          {showSuggestions && (
            <div className="absolute top-full left-0 right-0 bg-background border rounded-md shadow-lg z-10 max-h-64 overflow-y-auto">
              {filteredCities.length > 0 ? (
                filteredCities.map((city) => {
                  const isAlreadyAdded = clocks.some(clock => clock.timezone === city.timezone && clock.city === city.name);
                  return (
                    <button
                      key={city.uniqueKey}
                      onClick={() => !isAlreadyAdded && addClock(city)}
                      className={cn(
                        "w-full px-3 py-2 text-left flex items-center gap-2",
                        isAlreadyAdded 
                          ? "opacity-50 cursor-not-allowed bg-gray-50 dark:bg-gray-900" 
                          : "hover:bg-gray-100 dark:hover:bg-gray-800"
                      )}
                      data-testid={`option-city-${city.uniqueKey}`}
                      disabled={isAlreadyAdded || isLoading}
                    >
                      <Globe className="h-4 w-4 text-gray-400" />
                      <div className="flex-1">
                        <span className="font-medium">{city.name}</span>
                        <div className="text-xs text-gray-500">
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
                <div className="px-3 py-4 text-center text-gray-500">
                  <Globe className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No cities found for "{searchTerm}"</p>
                  <p className="text-xs mt-1">Try searching for major cities or capitals</p>
                </div>
              ) : (
                <div className="px-3 py-4 text-center text-gray-500">
                  <Search className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Type to search for cities</p>
                  <p className="text-xs mt-1">Search by city name, country, or timezone</p>
                </div>
              )}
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