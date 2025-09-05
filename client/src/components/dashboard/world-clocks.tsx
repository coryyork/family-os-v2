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
}

// Comprehensive city database with timezone mappings including smaller cities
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
  
  // US Cities - West Coast (Pacific Time)
  { name: "San Diego", timezone: "America/Los_Angeles" },
  { name: "San Francisco", timezone: "America/Los_Angeles" },
  { name: "Oakland", timezone: "America/Los_Angeles" },
  { name: "San Jose", timezone: "America/Los_Angeles" },
  { name: "Sacramento", timezone: "America/Los_Angeles" },
  { name: "Fresno", timezone: "America/Los_Angeles" },
  { name: "Long Beach", timezone: "America/Los_Angeles" },
  { name: "Anaheim", timezone: "America/Los_Angeles" },
  { name: "Santa Barbara", timezone: "America/Los_Angeles" },
  { name: "Santa Monica", timezone: "America/Los_Angeles" },
  { name: "Pasadena", timezone: "America/Los_Angeles" },
  { name: "Seattle", timezone: "America/Los_Angeles" },
  { name: "Portland", timezone: "America/Los_Angeles" },
  { name: "Spokane", timezone: "America/Los_Angeles" },
  { name: "Tacoma", timezone: "America/Los_Angeles" },
  { name: "Eugene", timezone: "America/Los_Angeles" },
  { name: "Salem", timezone: "America/Los_Angeles" },
  { name: "Las Vegas", timezone: "America/Los_Angeles" },
  { name: "Reno", timezone: "America/Los_Angeles" },
  
  // US Cities - Mountain Time
  { name: "Denver", timezone: "America/Denver" },
  { name: "Colorado Springs", timezone: "America/Denver" },
  { name: "Boulder", timezone: "America/Denver" },
  { name: "Salt Lake City", timezone: "America/Denver" },
  { name: "Provo", timezone: "America/Denver" },
  { name: "Boise", timezone: "America/Boise" },
  { name: "Albuquerque", timezone: "America/Denver" },
  { name: "Santa Fe", timezone: "America/Denver" },
  { name: "Billings", timezone: "America/Denver" },
  { name: "Missoula", timezone: "America/Denver" },
  { name: "Cheyenne", timezone: "America/Denver" },
  { name: "Casper", timezone: "America/Denver" },
  
  // US Cities - Arizona (No DST)
  { name: "Phoenix", timezone: "America/Phoenix" },
  { name: "Tucson", timezone: "America/Phoenix" },
  { name: "Mesa", timezone: "America/Phoenix" },
  { name: "Scottsdale", timezone: "America/Phoenix" },
  { name: "Flagstaff", timezone: "America/Phoenix" },
  
  // US Cities - Central Time
  { name: "Chicago", timezone: "America/Chicago" },
  { name: "Houston", timezone: "America/Chicago" },
  { name: "Dallas", timezone: "America/Chicago" },
  { name: "San Antonio", timezone: "America/Chicago" },
  { name: "Austin", timezone: "America/Chicago" },
  { name: "Fort Worth", timezone: "America/Chicago" },
  { name: "El Paso", timezone: "America/Denver" },
  { name: "Arlington", timezone: "America/Chicago" },
  { name: "Corpus Christi", timezone: "America/Chicago" },
  { name: "Plano", timezone: "America/Chicago" },
  { name: "Lubbock", timezone: "America/Chicago" },
  { name: "Garland", timezone: "America/Chicago" },
  { name: "Irving", timezone: "America/Chicago" },
  { name: "Laredo", timezone: "America/Chicago" },
  { name: "Amarillo", timezone: "America/Chicago" },
  { name: "Brownsville", timezone: "America/Chicago" },
  { name: "Little Rock", timezone: "America/Chicago" },
  { name: "Fayetteville", timezone: "America/Chicago" },
  { name: "Fort Smith", timezone: "America/Chicago" },
  { name: "Jonesboro", timezone: "America/Chicago" },
  { name: "Pine Bluff", timezone: "America/Chicago" },
  { name: "Hot Springs", timezone: "America/Chicago" },
  { name: "Springdale", timezone: "America/Chicago" },
  { name: "Rogers", timezone: "America/Chicago" },
  { name: "Conway", timezone: "America/Chicago" },
  { name: "North Little Rock", timezone: "America/Chicago" },
  { name: "Milwaukee", timezone: "America/Chicago" },
  { name: "Madison", timezone: "America/Chicago" },
  { name: "Green Bay", timezone: "America/Chicago" },
  { name: "Kenosha", timezone: "America/Chicago" },
  { name: "Racine", timezone: "America/Chicago" },
  { name: "Minneapolis", timezone: "America/Chicago" },
  { name: "Saint Paul", timezone: "America/Chicago" },
  { name: "Rochester", timezone: "America/Chicago" },
  { name: "Duluth", timezone: "America/Chicago" },
  { name: "Bloomington", timezone: "America/Chicago" },
  { name: "Kansas City", timezone: "America/Chicago" },
  { name: "St. Louis", timezone: "America/Chicago" },
  { name: "Springfield", timezone: "America/Chicago" },
  { name: "Columbia", timezone: "America/Chicago" },
  { name: "Independence", timezone: "America/Chicago" },
  { name: "Lee's Summit", timezone: "America/Chicago" },
  { name: "O'Fallon", timezone: "America/Chicago" },
  { name: "St. Joseph", timezone: "America/Chicago" },
  { name: "St. Charles", timezone: "America/Chicago" },
  { name: "St. Peters", timezone: "America/Chicago" },
  { name: "New Orleans", timezone: "America/Chicago" },
  { name: "Baton Rouge", timezone: "America/Chicago" },
  { name: "Shreveport", timezone: "America/Chicago" },
  { name: "Lafayette", timezone: "America/Chicago" },
  { name: "Lake Charles", timezone: "America/Chicago" },
  { name: "Kenner", timezone: "America/Chicago" },
  { name: "Bossier City", timezone: "America/Chicago" },
  { name: "Monroe", timezone: "America/Chicago" },
  { name: "Alexandria", timezone: "America/Chicago" },
  { name: "Houma", timezone: "America/Chicago" },
  { name: "Nashville", timezone: "America/Chicago" },
  { name: "Memphis", timezone: "America/Chicago" },
  { name: "Knoxville", timezone: "America/New_York" },
  { name: "Chattanooga", timezone: "America/New_York" },
  { name: "Clarksville", timezone: "America/Chicago" },
  { name: "Murfreesboro", timezone: "America/Chicago" },
  { name: "Jackson", timezone: "America/Chicago" },
  { name: "Franklin", timezone: "America/Chicago" },
  { name: "Johnson City", timezone: "America/New_York" },
  { name: "Bartlett", timezone: "America/Chicago" },
  
  // US Cities - Eastern Time
  { name: "New York", timezone: "America/New_York" },
  { name: "Brooklyn", timezone: "America/New_York" },
  { name: "Queens", timezone: "America/New_York" },
  { name: "Manhattan", timezone: "America/New_York" },
  { name: "Bronx", timezone: "America/New_York" },
  { name: "Staten Island", timezone: "America/New_York" },
  { name: "Buffalo", timezone: "America/New_York" },
  { name: "Rochester", timezone: "America/New_York" },
  { name: "Yonkers", timezone: "America/New_York" },
  { name: "Syracuse", timezone: "America/New_York" },
  { name: "Albany", timezone: "America/New_York" },
  { name: "New Rochelle", timezone: "America/New_York" },
  { name: "Mount Vernon", timezone: "America/New_York" },
  { name: "Schenectady", timezone: "America/New_York" },
  { name: "Utica", timezone: "America/New_York" },
  { name: "White Plains", timezone: "America/New_York" },
  { name: "Boston", timezone: "America/New_York" },
  { name: "Worcester", timezone: "America/New_York" },
  { name: "Springfield", timezone: "America/New_York" },
  { name: "Lowell", timezone: "America/New_York" },
  { name: "Cambridge", timezone: "America/New_York" },
  { name: "New Bedford", timezone: "America/New_York" },
  { name: "Brockton", timezone: "America/New_York" },
  { name: "Quincy", timezone: "America/New_York" },
  { name: "Lynn", timezone: "America/New_York" },
  { name: "Fall River", timezone: "America/New_York" },
  { name: "Newton", timezone: "America/New_York" },
  { name: "Lawrence", timezone: "America/New_York" },
  { name: "Somerville", timezone: "America/New_York" },
  { name: "Framingham", timezone: "America/New_York" },
  { name: "Haverhill", timezone: "America/New_York" },
  { name: "Waltham", timezone: "America/New_York" },
  { name: "Malden", timezone: "America/New_York" },
  { name: "Brookline", timezone: "America/New_York" },
  { name: "Plymouth", timezone: "America/New_York" },
  { name: "Medford", timezone: "America/New_York" },
  { name: "Taunton", timezone: "America/New_York" },
  { name: "Chicopee", timezone: "America/New_York" },
  { name: "Weymouth", timezone: "America/New_York" },
  { name: "Revere", timezone: "America/New_York" },
  { name: "Peabody", timezone: "America/New_York" },
  { name: "Methuen", timezone: "America/New_York" },
  { name: "Barnstable", timezone: "America/New_York" },
  { name: "Pittsfield", timezone: "America/New_York" },
  { name: "Attleboro", timezone: "America/New_York" },
  { name: "Everett", timezone: "America/New_York" },
  { name: "Salem", timezone: "America/New_York" },
  { name: "Westfield", timezone: "America/New_York" },
  { name: "Leominster", timezone: "America/New_York" },
  { name: "Fitchburg", timezone: "America/New_York" },
  { name: "Beverly", timezone: "America/New_York" },
  { name: "Holyoke", timezone: "America/New_York" },
  { name: "Marlborough", timezone: "America/New_York" },
  { name: "Woburn", timezone: "America/New_York" },
  { name: "Amherst", timezone: "America/New_York" },
  { name: "Braintree", timezone: "America/New_York" },
  { name: "Shrewsbury", timezone: "America/New_York" },
  { name: "Chelsea", timezone: "America/New_York" },
  { name: "Dartmouth", timezone: "America/New_York" },
  { name: "Watertown", timezone: "America/New_York" },
  { name: "Franklin", timezone: "America/New_York" },
  { name: "Dracut", timezone: "America/New_York" },
  { name: "Needham", timezone: "America/New_York" },
  { name: "Wellesley", timezone: "America/New_York" },
  { name: "Miami", timezone: "America/New_York" },
  { name: "Jacksonville", timezone: "America/New_York" },
  { name: "Tampa", timezone: "America/New_York" },
  { name: "Orlando", timezone: "America/New_York" },
  { name: "St. Petersburg", timezone: "America/New_York" },
  { name: "Hialeah", timezone: "America/New_York" },
  { name: "Tallahassee", timezone: "America/New_York" },
  { name: "Fort Lauderdale", timezone: "America/New_York" },
  { name: "Port St. Lucie", timezone: "America/New_York" },
  { name: "Cape Coral", timezone: "America/New_York" },
  { name: "Pembroke Pines", timezone: "America/New_York" },
  { name: "Hollywood", timezone: "America/New_York" },
  { name: "Miramar", timezone: "America/New_York" },
  { name: "Gainesville", timezone: "America/New_York" },
  { name: "Coral Springs", timezone: "America/New_York" },
  { name: "Miami Gardens", timezone: "America/New_York" },
  { name: "Clearwater", timezone: "America/New_York" },
  { name: "Palm Bay", timezone: "America/New_York" },
  { name: "West Palm Beach", timezone: "America/New_York" },
  { name: "Pompano Beach", timezone: "America/New_York" },
  { name: "Lakeland", timezone: "America/New_York" },
  { name: "Davie", timezone: "America/New_York" },
  { name: "Miami Beach", timezone: "America/New_York" },
  { name: "Sunrise", timezone: "America/New_York" },
  { name: "Plantation", timezone: "America/New_York" },
  { name: "Boca Raton", timezone: "America/New_York" },
  { name: "Deltona", timezone: "America/New_York" },
  { name: "Largo", timezone: "America/New_York" },
  { name: "Deerfield Beach", timezone: "America/New_York" },
  { name: "Boynton Beach", timezone: "America/New_York" },
  { name: "Lauderhill", timezone: "America/New_York" },
  { name: "Weston", timezone: "America/New_York" },
  { name: "Homestead", timezone: "America/New_York" },
  { name: "Delray Beach", timezone: "America/New_York" },
  { name: "Tamarac", timezone: "America/New_York" },
  { name: "Daytona Beach", timezone: "America/New_York" },
  { name: "North Miami", timezone: "America/New_York" },
  { name: "Wellington", timezone: "America/New_York" },
  { name: "North Port", timezone: "America/New_York" },
  { name: "Jupiter", timezone: "America/New_York" },
  { name: "Ocala", timezone: "America/New_York" },
  { name: "Port Orange", timezone: "America/New_York" },
  { name: "Margate", timezone: "America/New_York" },
  { name: "Coconut Creek", timezone: "America/New_York" },
  { name: "Sanford", timezone: "America/New_York" },
  { name: "Sarasota", timezone: "America/New_York" },
  { name: "Pensacola", timezone: "America/Chicago" },
  { name: "Kissimmee", timezone: "America/New_York" },
  { name: "Bradenton", timezone: "America/New_York" },
  { name: "Palm Coast", timezone: "America/New_York" },
  { name: "Pinellas Park", timezone: "America/New_York" },
  { name: "Fort Myers", timezone: "America/New_York" },
  { name: "Orlando", timezone: "America/New_York" },
  { name: "Altamonte Springs", timezone: "America/New_York" },
  { name: "Melbourne", timezone: "America/New_York" },
  { name: "Lakewood", timezone: "America/New_York" },
  { name: "St. Cloud", timezone: "America/New_York" },
  { name: "Aventura", timezone: "America/New_York" },
  { name: "Titusville", timezone: "America/New_York" },
  { name: "Apopka", timezone: "America/New_York" },
  { name: "Doral", timezone: "America/New_York" },
  { name: "Cutler Bay", timezone: "America/New_York" },
  { name: "Leesburg", timezone: "America/New_York" },
  { name: "Winter Haven", timezone: "America/New_York" },
  { name: "Casselberry", timezone: "America/New_York" },
  { name: "Winter Springs", timezone: "America/New_York" },
  { name: "Winter Park", timezone: "America/New_York" },
  { name: "Clermont", timezone: "America/New_York" },
  { name: "The Villages", timezone: "America/New_York" },
  { name: "Haines City", timezone: "America/New_York" },
  { name: "Lake Mary", timezone: "America/New_York" },
  { name: "Ocoee", timezone: "America/New_York" },
  { name: "Eustis", timezone: "America/New_York" },
  { name: "Mount Dora", timezone: "America/New_York" },
  { name: "Minneola", timezone: "America/New_York" },
  { name: "Longwood", timezone: "America/New_York" },
  { name: "Mascotte", timezone: "America/New_York" },
  { name: "Groveland", timezone: "America/New_York" },
  { name: "Tavares", timezone: "America/New_York" },
  { name: "Montverde", timezone: "America/New_York" },
  { name: "Umatilla", timezone: "America/New_York" },
  { name: "Fruitland Park", timezone: "America/New_York" },
  { name: "Lady Lake", timezone: "America/New_York" },
  { name: "Wildwood", timezone: "America/New_York" },
  { name: "Sumterville", timezone: "America/New_York" },
  { name: "Center Hill", timezone: "America/New_York" },
  { name: "Coleman", timezone: "America/New_York" },
  { name: "Webster", timezone: "America/New_York" },
  { name: "Bushnell", timezone: "America/New_York" },
  
  // Canada
  { name: "Vancouver", timezone: "America/Vancouver" },
  { name: "Montreal", timezone: "America/Montreal" },
  { name: "Calgary", timezone: "America/Edmonton" },
  { name: "Ottawa", timezone: "America/Toronto" },
  { name: "Edmonton", timezone: "America/Edmonton" },
  { name: "Mississauga", timezone: "America/Toronto" },
  { name: "Winnipeg", timezone: "America/Winnipeg" },
  { name: "Quebec City", timezone: "America/Montreal" },
  { name: "Hamilton", timezone: "America/Toronto" },
  { name: "Brampton", timezone: "America/Toronto" },
  { name: "Surrey", timezone: "America/Vancouver" },
  { name: "Laval", timezone: "America/Montreal" },
  { name: "Halifax", timezone: "America/Halifax" },
  { name: "London", timezone: "America/Toronto" },
  { name: "Markham", timezone: "America/Toronto" },
  { name: "Vaughan", timezone: "America/Toronto" },
  { name: "Gatineau", timezone: "America/Montreal" },
  { name: "Longueuil", timezone: "America/Montreal" },
  { name: "Burnaby", timezone: "America/Vancouver" },
  { name: "Saskatoon", timezone: "America/Regina" },
  { name: "Kitchener", timezone: "America/Toronto" },
  { name: "Windsor", timezone: "America/Toronto" },
  { name: "Regina", timezone: "America/Regina" },
  { name: "Richmond", timezone: "America/Vancouver" },
  { name: "Richmond Hill", timezone: "America/Toronto" },
  { name: "Oakville", timezone: "America/Toronto" },
  { name: "Burlington", timezone: "America/Toronto" },
  { name: "Greater Sudbury", timezone: "America/Toronto" },
  { name: "Sherbrooke", timezone: "America/Montreal" },
  { name: "Oshawa", timezone: "America/Toronto" },
  { name: "Saguenay", timezone: "America/Montreal" },
  { name: "Lévis", timezone: "America/Montreal" },
  { name: "Barrie", timezone: "America/Toronto" },
  { name: "Abbotsford", timezone: "America/Vancouver" },
  { name: "Coquitlam", timezone: "America/Vancouver" },
  { name: "St. Catharines", timezone: "America/Toronto" },
  { name: "Trois-Rivières", timezone: "America/Montreal" },
  { name: "Guelph", timezone: "America/Toronto" },
  { name: "Cambridge", timezone: "America/Toronto" },
  { name: "Whitby", timezone: "America/Toronto" },
  { name: "Kelowna", timezone: "America/Vancouver" },
  { name: "Kingston", timezone: "America/Toronto" },
  { name: "Ajax", timezone: "America/Toronto" },
  { name: "Langley", timezone: "America/Vancouver" },
  { name: "Saanich", timezone: "America/Vancouver" },
  { name: "Milton", timezone: "America/Toronto" },
  { name: "Moncton", timezone: "America/Moncton" },
  { name: "Thunder Bay", timezone: "America/Toronto" },
  { name: "Dieppe", timezone: "America/Moncton" },
  { name: "Waterloo", timezone: "America/Toronto" },
  { name: "Delta", timezone: "America/Vancouver" },
  { name: "Chatham-Kent", timezone: "America/Toronto" },
  { name: "Red Deer", timezone: "America/Edmonton" },
  { name: "Kamloops", timezone: "America/Vancouver" },
  { name: "Brantford", timezone: "America/Toronto" },
  { name: "Cape Breton", timezone: "America/Halifax" },
  { name: "Lethbridge", timezone: "America/Edmonton" },
  { name: "Saint-Jean-sur-Richelieu", timezone: "America/Montreal" },
  { name: "Clarington", timezone: "America/Toronto" },
  { name: "Pickering", timezone: "America/Toronto" },
  { name: "Nanaimo", timezone: "America/Vancouver" },
  { name: "Sudbury", timezone: "America/Toronto" },
  { name: "North Vancouver", timezone: "America/Vancouver" },
  { name: "Brossard", timezone: "America/Montreal" },
  { name: "Repentigny", timezone: "America/Montreal" },
  { name: "Newmarket", timezone: "America/Toronto" },
  { name: "Chilliwack", timezone: "America/Vancouver" },
  { name: "White Rock", timezone: "America/Vancouver" },
  { name: "Maple Ridge", timezone: "America/Vancouver" },
  { name: "Peterborough", timezone: "America/Toronto" },
  { name: "Kawartha Lakes", timezone: "America/Toronto" },
  { name: "Prince George", timezone: "America/Vancouver" },
  { name: "Sault Ste. Marie", timezone: "America/Toronto" },
  { name: "Sarnia", timezone: "America/Toronto" },
  { name: "Wood Buffalo", timezone: "America/Edmonton" },
  { name: "New Westminster", timezone: "America/Vancouver" },
  { name: "Châteauguay", timezone: "America/Montreal" },
  { name: "Saint-Jérôme", timezone: "America/Montreal" },
  { name: "Drummondville", timezone: "America/Montreal" },
  { name: "Saint John", timezone: "America/Moncton" },
  { name: "Caledon", timezone: "America/Toronto" },
  { name: "St. Albert", timezone: "America/Edmonton" },
  { name: "Medicine Hat", timezone: "America/Edmonton" },
  { name: "Granby", timezone: "America/Montreal" },
  { name: "Charlottetown", timezone: "America/Halifax" },
  { name: "Blainville", timezone: "America/Montreal" },
  { name: "North Bay", timezone: "America/Toronto" },
  { name: "Brandon", timezone: "America/Winnipeg" },
  { name: "Rimouski", timezone: "America/Montreal" },
  { name: "Welland", timezone: "America/Toronto" },
  { name: "Cornwall", timezone: "America/Toronto" },
  { name: "Shawinigan", timezone: "America/Montreal" },
  { name: "Sept-Îles", timezone: "America/Montreal" },
  { name: "Rouyn-Noranda", timezone: "America/Montreal" },
  { name: "Val-d'Or", timezone: "America/Montreal" },
  { name: "Timmins", timezone: "America/Toronto" },
  { name: "Saint-Georges", timezone: "America/Montreal" },
  { name: "Salaberry-de-Valleyfield", timezone: "America/Montreal" },
  { name: "Prince Albert", timezone: "America/Regina" },
  { name: "Sarnia-Clearwater", timezone: "America/Toronto" },
  { name: "Moose Jaw", timezone: "America/Regina" },
  { name: "Joliette", timezone: "America/Montreal" },
  { name: "Victoriaville", timezone: "America/Montreal" },
  { name: "Fredericton", timezone: "America/Moncton" },
  { name: "Vernon", timezone: "America/Vancouver" },
  { name: "Campbell River", timezone: "America/Vancouver" },
  { name: "Penticton", timezone: "America/Vancouver" },
  { name: "Fort McMurray", timezone: "America/Edmonton" },
  { name: "Courtenay", timezone: "America/Vancouver" },
  { name: "Cranbrook", timezone: "America/Edmonton" },
  { name: "Cornwall", timezone: "America/Toronto" },
  { name: "Grande Prairie", timezone: "America/Edmonton" },
  { name: "Lloydminster", timezone: "America/Edmonton" },
  { name: "Swift Current", timezone: "America/Regina" },
  { name: "Yorkton", timezone: "America/Regina" },
  { name: "Thompson", timezone: "America/Winnipeg" },
  { name: "The Pas", timezone: "America/Winnipeg" },
  { name: "Portage la Prairie", timezone: "America/Winnipeg" },
  { name: "Steinbach", timezone: "America/Winnipeg" },
  { name: "Winkler", timezone: "America/Winnipeg" },
  { name: "Selkirk", timezone: "America/Winnipeg" },
  { name: "Dauphin", timezone: "America/Winnipeg" },
  { name: "Flin Flon", timezone: "America/Winnipeg" },
  { name: "Morden", timezone: "America/Winnipeg" },
  { name: "Neepawa", timezone: "America/Winnipeg" },
  { name: "Stonewall", timezone: "America/Winnipeg" },
  { name: "Carman", timezone: "America/Winnipeg" },
  { name: "Altona", timezone: "America/Winnipeg" },
  { name: "Gimli", timezone: "America/Winnipeg" },
  { name: "Virden", timezone: "America/Winnipeg" },
  { name: "Souris", timezone: "America/Winnipeg" },
  { name: "Minnedosa", timezone: "America/Winnipeg" },
  { name: "Russell", timezone: "America/Winnipeg" },
  { name: "Boissevain", timezone: "America/Winnipeg" },
  { name: "Killarney", timezone: "America/Winnipeg" },
  { name: "Pilot Mound", timezone: "America/Winnipeg" },
  { name: "Deloraine", timezone: "America/Winnipeg" },
  { name: "Melita", timezone: "America/Winnipeg" },
  { name: "Roblin", timezone: "America/Winnipeg" },
  { name: "Swan River", timezone: "America/Winnipeg" },
  { name: "Snow Lake", timezone: "America/Winnipeg" },
  { name: "Leaf Rapids", timezone: "America/Winnipeg" },
  { name: "Churchill", timezone: "America/Winnipeg" },
  { name: "Lynn Lake", timezone: "America/Winnipeg" },
  { name: "Gillam", timezone: "America/Winnipeg" },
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
  const [isLoading, setIsLoading] = useState(false);

  // Filter cities based on search term with enhanced search
  const filteredCities = worldCities.filter(city => {
    const searchLower = searchTerm.toLowerCase();
    return city.name.toLowerCase().includes(searchLower) ||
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
    if (clocks.some(clock => clock.timezone === city.timezone)) {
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
                  const isAlreadyAdded = clocks.some(clock => clock.timezone === city.timezone);
                  return (
                    <button
                      key={city.name}
                      onClick={() => !isAlreadyAdded && addClock(city)}
                      className={cn(
                        "w-full px-3 py-2 text-left flex items-center gap-2",
                        isAlreadyAdded 
                          ? "opacity-50 cursor-not-allowed bg-gray-50 dark:bg-gray-900" 
                          : "hover:bg-gray-100 dark:hover:bg-gray-800"
                      )}
                      data-testid={`option-city-${city.name.toLowerCase().replace(/\s+/g, '-')}`}
                      disabled={isAlreadyAdded || isLoading}
                    >
                      <Globe className="h-4 w-4 text-gray-400" />
                      <div className="flex-1">
                        <span className="font-medium">{city.name}</span>
                        <div className="text-xs text-gray-500">
                          {city.timezone}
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
                  <p className="text-xs mt-1">Search by city name or timezone</p>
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