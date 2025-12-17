import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Helmet } from "react-helmet-async";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import type { Team } from "@shared/schema";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

function isWeekend(dayOfWeek: number): boolean {
  return dayOfWeek === 5 || dayOfWeek === 6;
}

export default function PreloadedYearPage() {
  const { user } = useAuth();
  const { selectedTeamId, setSelectedTeamId } = useTeam();
  const [selectedYear, setSelectedYear] = useState(2025);
  const today = new Date();

  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
  };

  const canGoBack = selectedYear > 2025;
  const canGoForward = selectedYear < 2028;

  const navigateYear = (direction: "prev" | "next") => {
    if (direction === "prev" && canGoBack) {
      setSelectedYear(selectedYear - 1);
    } else if (direction === "next" && canGoForward) {
      setSelectedYear(selectedYear + 1);
    }
  };

  const renderMonthRow = (monthIndex: number) => {
    const daysInMonth = getDaysInMonth(selectedYear, monthIndex);
    const firstDay = getFirstDayOfMonth(selectedYear, monthIndex);
    const cells: JSX.Element[] = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push(
        <div key={`empty-${i}`} className="w-6 h-6 flex items-center justify-center text-xs" />
      );
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayOfWeek = (firstDay + day - 1) % 7;
      const isWeekendDay = isWeekend(dayOfWeek);
      const isToday = 
        selectedYear === today.getFullYear() && 
        monthIndex === today.getMonth() && 
        day === today.getDate();

      cells.push(
        <div
          key={day}
          data-testid={`day-${selectedYear}-${monthIndex + 1}-${day}`}
          className={`w-6 h-6 flex items-center justify-center text-xs rounded ${
            isToday 
              ? "bg-primary text-primary-foreground font-bold" 
              : isWeekendDay 
                ? "bg-muted text-muted-foreground" 
                : "text-foreground"
          }`}
        >
          {day}
        </div>
      );
    }

    const totalCells = firstDay + daysInMonth;
    const remainingCells = 37 - totalCells;
    for (let i = 0; i < remainingCells; i++) {
      cells.push(
        <div key={`end-empty-${i}`} className="w-6 h-6 flex items-center justify-center text-xs" />
      );
    }

    return cells;
  };

  const renderWeekdayHeaders = () => {
    const headers: JSX.Element[] = [];
    for (let week = 0; week < 5; week++) {
      WEEKDAYS.forEach((day, index) => {
        const isWeekendDay = index === 5 || index === 6;
        headers.push(
          <div
            key={`${week}-${index}`}
            className={`w-6 h-5 flex items-center justify-center text-[10px] font-medium ${
              isWeekendDay ? "text-muted-foreground" : "text-muted-foreground"
            }`}
          >
            {day}
          </div>
        );
      });
    }
    headers.push(
      <div key="extra-1" className="w-6 h-5 flex items-center justify-center text-[10px] font-medium text-muted-foreground">M</div>,
      <div key="extra-2" className="w-6 h-5 flex items-center justify-center text-[10px] font-medium text-muted-foreground">T</div>
    );
    return headers;
  };

  return (
    <>
      <Helmet>
        <title>The Preloaded Year | Day Zero</title>
        <meta name="description" content="View and plan your entire year at a glance with the annual calendar view." />
      </Helmet>
      
      <div className="flex h-screen bg-background">
        <Sidebar 
          user={user}
          teams={teams ?? []}
          selectedTeamId={selectedTeamId}
          onTeamChange={handleTeamChange}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header 
            teams={teams}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
          <main className="flex-1 overflow-auto p-6">
            <div className="max-w-[1400px] mx-auto">
              <div className="flex items-center justify-between mb-8">
                <h1 className="text-3xl font-light text-foreground">The Preloaded Year™</h1>
                
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigateYear("prev")}
                    disabled={!canGoBack}
                    data-testid="button-prev-year"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  
                  <span className="text-3xl font-light text-muted-foreground" data-testid="text-current-year">
                    {selectedYear}
                  </span>
                  
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigateYear("next")}
                    disabled={!canGoForward}
                    data-testid="button-next-year"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[1200px]">
                  <div className="flex border-b border-border pb-2 mb-2">
                    <div className="w-24 flex-shrink-0" />
                    <div className="flex gap-0">
                      {renderWeekdayHeaders()}
                    </div>
                  </div>

                  {MONTHS.map((month, monthIndex) => (
                    <div
                      key={month}
                      className="flex items-center border-b border-border/50 py-1"
                      data-testid={`row-month-${monthIndex + 1}`}
                    >
                      <div className="w-24 flex-shrink-0 text-sm text-muted-foreground pr-4 text-right">
                        {month}
                      </div>
                      <div className="flex gap-0">
                        {renderMonthRow(monthIndex)}
                      </div>
                    </div>
                  ))}

                  <div className="flex border-t border-border pt-2 mt-2">
                    <div className="w-24 flex-shrink-0" />
                    <div className="flex gap-0">
                      {renderWeekdayHeaders()}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex items-center gap-6 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-muted rounded" />
                  <span>Weekend</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-primary rounded" />
                  <span>Today</span>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
