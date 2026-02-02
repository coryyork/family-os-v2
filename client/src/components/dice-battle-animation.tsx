import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sword, Shield, Trophy, Skull, Dices } from "lucide-react";
import { cn } from "@/lib/utils";

interface DiceBattleAnimationProps {
  isOpen: boolean;
  onClose: () => void;
  battleData: {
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
  } | null;
}

const DiceFace = ({ value, isRolling, delay = 0 }: { 
  value: number; 
  isRolling: boolean; 
  delay?: number;
}) => {
  const [displayValue, setDisplayValue] = useState(1);

  useEffect(() => {
    if (isRolling) {
      const interval = setInterval(() => {
        setDisplayValue(Math.floor(Math.random() * 6) + 1);
      }, 80);

      const timeout = setTimeout(() => {
        clearInterval(interval);
        setDisplayValue(value);
      }, 800 + delay);

      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
      };
    } else {
      setDisplayValue(value);
    }
  }, [isRolling, value, delay]);

  const getDots = (val: number) => {
    const dotPositions: Record<number, string[]> = {
      1: ["center"],
      2: ["top-right", "bottom-left"],
      3: ["top-right", "center", "bottom-left"],
      4: ["top-left", "top-right", "bottom-left", "bottom-right"],
      5: ["top-left", "top-right", "center", "bottom-left", "bottom-right"],
      6: ["top-left", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-right"],
    };
    return dotPositions[val] || [];
  };

  const getPosition = (pos: string) => {
    const positions: Record<string, string> = {
      "top-left": "top-1 left-1",
      "top-right": "top-1 right-1",
      "middle-left": "top-1/2 -translate-y-1/2 left-1",
      "middle-right": "top-1/2 -translate-y-1/2 right-1",
      "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
      "bottom-left": "bottom-1 left-1",
      "bottom-right": "bottom-1 right-1",
    };
    return positions[pos] || "";
  };

  return (
    <div
      className={cn(
        "relative w-10 h-10 rounded-lg shadow-lg bg-white dark:bg-gray-700 transition-all duration-300",
        isRolling && "animate-bounce"
      )}
    >
      {getDots(displayValue).map((pos, i) => (
        <div
          key={i}
          className={cn(
            "absolute w-1.5 h-1.5 rounded-full bg-gray-800 dark:bg-gray-200",
            getPosition(pos)
          )}
        />
      ))}
    </div>
  );
};

export default function DiceBattleAnimation({ isOpen, onClose, battleData }: DiceBattleAnimationProps) {
  const [phase, setPhase] = useState<"intro" | "battle" | "result">("intro");
  const [displayDice, setDisplayDice] = useState<number[]>([1, 1, 1]);

  useEffect(() => {
    if (isOpen && battleData) {
      setPhase("intro");
      setDisplayDice([1, 1, 1]);

      const battleTimer = setTimeout(() => {
        setPhase("battle");
      }, 1200);

      return () => clearTimeout(battleTimer);
    }
  }, [isOpen, battleData]);

  useEffect(() => {
    if (phase === "battle") {
      const rollInterval = setInterval(() => {
        setDisplayDice([
          Math.floor(Math.random() * 6) + 1,
          Math.floor(Math.random() * 6) + 1,
          Math.floor(Math.random() * 6) + 1,
        ]);
      }, 100);

      const resultTimer = setTimeout(() => {
        clearInterval(rollInterval);
        setPhase("result");
      }, 2000);

      return () => {
        clearInterval(rollInterval);
        clearTimeout(resultTimer);
      };
    }
  }, [phase]);

  if (!battleData) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Dices className="w-5 h-5 text-amber-500" />
            Battle for {battleData.territoryName}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {phase === "intro" && (
            <div className="text-center py-8 animate-pulse">
              <Sword className="w-16 h-16 mx-auto text-red-500 animate-bounce" />
              <p className="text-xl font-bold mt-4">Prepare for Battle!</p>
              <p className="text-muted-foreground mt-2">
                {battleData.attackerName} attacks {battleData.defenderName || "Undefended Territory"}
              </p>
              <div className="mt-4 flex justify-center gap-8 text-sm">
                <div className="text-center">
                  <Badge variant="outline" className="bg-red-500/10 text-red-600">
                    <Sword className="w-3 h-3 mr-1" />
                    {battleData.attackerTroops} troops
                  </Badge>
                </div>
                <span className="text-muted-foreground">vs</span>
                <div className="text-center">
                  <Badge variant="outline" className="bg-blue-500/10 text-blue-600">
                    <Shield className="w-3 h-3 mr-1" />
                    {battleData.defenderTroops} troops
                  </Badge>
                </div>
              </div>
            </div>
          )}

          {phase === "battle" && (
            <div className="text-center py-6 space-y-6">
              <div className="flex justify-center gap-4 items-center">
                <Sword className="w-8 h-8 text-red-500 animate-pulse" />
                <div className="flex gap-2">
                  {displayDice.map((die, i) => (
                    <DiceFace key={i} value={die} isRolling={true} delay={i * 50} />
                  ))}
                </div>
                <Shield className="w-8 h-8 text-blue-500 animate-pulse" />
              </div>
              <p className="text-lg font-bold animate-pulse">Battle in progress...</p>
              <p className="text-sm text-muted-foreground">
                Rolling dice to determine the outcome
              </p>
            </div>
          )}

          {phase === "result" && (
            <div className="text-center py-6 space-y-4">
              {battleData.attackerWon ? (
                <>
                  <Trophy className="w-16 h-16 mx-auto text-yellow-500 animate-bounce" />
                  <p className="text-2xl font-bold text-green-600">Victory!</p>
                  <p className="text-muted-foreground">
                    {battleData.attackerName} conquered {battleData.territoryName}!
                  </p>
                </>
              ) : (
                <>
                  <Skull className="w-16 h-16 mx-auto text-gray-500" />
                  <p className="text-2xl font-bold text-red-600">Defeat</p>
                  <p className="text-muted-foreground">
                    The attack on {battleData.territoryName} failed.
                  </p>
                </>
              )}

              <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                <div className="bg-muted rounded-lg p-3">
                  <p className="font-medium flex items-center justify-center gap-1">
                    <Sword className="w-4 h-4 text-red-500" />
                    Attacker
                  </p>
                  <p className="text-xl text-red-500 font-bold">-{battleData.attackerLosses}</p>
                  <p className="text-xs text-muted-foreground">troops lost in battle</p>
                </div>
                <div className="bg-muted rounded-lg p-3">
                  <p className="font-medium flex items-center justify-center gap-1">
                    <Shield className="w-4 h-4 text-blue-500" />
                    Defender
                  </p>
                  <p className="text-xl text-red-500 font-bold">-{battleData.defenderLosses}</p>
                  <p className="text-xs text-muted-foreground">troops lost in battle</p>
                </div>
              </div>

              <div className="bg-amber-500/10 rounded-lg p-3 text-sm mt-4">
                <p className="text-muted-foreground">
                  <span className="font-medium text-amber-600">Remember:</span> Battles use dice - 
                  attackers roll up to 3, defenders up to 2. Ties favor the defender!
                </p>
              </div>

              <Button onClick={onClose} className="mt-4">
                Continue
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
