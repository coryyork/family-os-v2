import * as React from "react";
import { Check, ChevronsUpDown, User as UserIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface SearchableUserOption {
  id: string;
  name: string;
  profilePhotoPath?: string | null;
}

interface SearchableUserSelectProps {
  users: SearchableUserOption[];
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  placeholder?: string;
  unassignedLabel?: string;
  includeUnassigned?: boolean;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  "data-testid"?: string;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function UserAvatar({ user, size = 20 }: { user: SearchableUserOption; size?: number }) {
  const dim = { width: size, height: size };
  if (user.profilePhotoPath) {
    return (
      <img
        src={user.profilePhotoPath}
        alt={user.name}
        style={dim}
        className="rounded-full object-cover shrink-0"
      />
    );
  }
  return (
    <div
      style={dim}
      className="rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-semibold shrink-0"
    >
      {getInitials(user.name)}
    </div>
  );
}

interface SearchableUserCommandListProps {
  users: SearchableUserOption[];
  value?: string | null;
  onSelect: (id: string | null) => void;
  includeUnassigned?: boolean;
  unassignedLabel?: string;
  emptyLabel?: string;
  searchPlaceholder?: string;
  searchTestId?: string;
  optionTestIdPrefix?: string;
  unassignedTestId?: string;
  multiple?: boolean;
  selectedIds?: string[];
}

export function SearchableUserCommandList({
  users,
  value,
  onSelect,
  includeUnassigned = false,
  unassignedLabel = "Unassigned",
  emptyLabel = "No people found.",
  searchPlaceholder = "Search people…",
  searchTestId = "input-user-search",
  optionTestIdPrefix = "option-user",
  unassignedTestId = "option-user-unassigned",
  multiple = false,
  selectedIds,
}: SearchableUserCommandListProps) {
  const sortedUsers = React.useMemo(
    () =>
      [...users].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      ),
    [users],
  );

  const selectedSet = React.useMemo(
    () => new Set(selectedIds ?? []),
    [selectedIds],
  );

  const isUnassigned = !value;
  const isSelected = (id: string) =>
    multiple ? selectedSet.has(id) : value === id;

  return (
    <Command
      filter={(itemValue, search) => {
        if (!search) return 1;
        return itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
      }}
    >
      <CommandInput placeholder={searchPlaceholder} data-testid={searchTestId} />
      <CommandList>
        <CommandEmpty>{emptyLabel}</CommandEmpty>
        <CommandGroup>
          {includeUnassigned && !multiple && (
            <CommandItem
              value={`__unassigned__ ${unassignedLabel}`}
              onSelect={() => onSelect(null)}
              data-testid={unassignedTestId}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                <UserIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{unassignedLabel}</span>
              </span>
              <Check
                className={cn(
                  "ml-2 h-4 w-4",
                  isUnassigned ? "opacity-100" : "opacity-0",
                )}
              />
            </CommandItem>
          )}
          {sortedUsers.map((user) => (
            <CommandItem
              key={user.id}
              value={`${user.name} ${user.id}`}
              onSelect={() => onSelect(user.id)}
              data-testid={`${optionTestIdPrefix}-${user.id}`}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                <UserAvatar user={user} />
                <span className="truncate">{user.name}</span>
              </span>
              <Check
                className={cn(
                  "ml-2 h-4 w-4",
                  isSelected(user.id) ? "opacity-100" : "opacity-0",
                )}
              />
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

export function SearchableUserSelect({
  users,
  value,
  onChange,
  placeholder = "Unassigned",
  unassignedLabel = "Unassigned",
  includeUnassigned = true,
  disabled,
  className,
  triggerClassName,
  "data-testid": dataTestId,
}: SearchableUserSelectProps) {
  const [open, setOpen] = React.useState(false);

  const selected = value ? users.find((u) => u.id === value) ?? null : null;

  const handleSelect = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          data-testid={dataTestId}
          className={cn(
            "w-full justify-between font-normal",
            !selected && "text-muted-foreground",
            triggerClassName,
          )}
        >
          {selected ? (
            <span className="flex items-center gap-2 min-w-0">
              <UserAvatar user={selected} />
              <span className="truncate">{selected.name}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2 min-w-0">
              <UserIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{placeholder}</span>
            </span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn("w-[--radix-popover-trigger-width] p-0", className)}
        align="start"
      >
        <SearchableUserCommandList
          users={users}
          value={value ?? null}
          onSelect={handleSelect}
          includeUnassigned={includeUnassigned}
          unassignedLabel={unassignedLabel}
        />
      </PopoverContent>
    </Popover>
  );
}
