import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, addDays, addHours, addMinutes, addMonths, addQuarters, addYears, addWeeks, isWeekend } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { CalendarIcon, Clock, RefreshCw } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import type { Todo } from "@shared/schema";

const recurrenceSchema = z.object({
  creationStrategy: z.enum(["all_at_once", "spawn_at_due_date"]),
  recurrenceType: z.enum(["minute", "hourly", "daily", "weekly", "monthly", "quarterly", "yearly"]),
  interval: z.number().min(1).max(100),
  endDate: z.date().optional(),
  weekdaysOnly: z.boolean().optional(),
  daysOfWeek: z.array(z.string()).optional(),
});

type RecurrenceFormData = z.infer<typeof recurrenceSchema>;

interface RecurringTodoDialogProps {
  isOpen: boolean;
  onClose: () => void;
  todo: Todo;
}

const WEEKDAYS = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

export const RecurringTodoDialog: React.FC<RecurringTodoDialogProps> = ({
  isOpen,
  onClose,
  todo,
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [previewCount, setPreviewCount] = useState(0);

  const form = useForm<RecurrenceFormData>({
    resolver: zodResolver(recurrenceSchema),
    defaultValues: {
      creationStrategy: "all_at_once",
      recurrenceType: "daily",
      interval: 1,
      weekdaysOnly: false,
      daysOfWeek: [],
    },
  });

  const watchedValues = form.watch();

  // Calculate preview count based on settings
  useEffect(() => {
    if (!todo.dueDate || !watchedValues.endDate) {
      setPreviewCount(0);
      return;
    }

    const startDate = new Date(todo.dueDate);
    const endDate = watchedValues.endDate;
    let count = 0;
    let currentDate = new Date(startDate);

    while (currentDate <= endDate && count < 100) {
      // Skip weekends if weekdaysOnly is true for daily recurrence
      if (watchedValues.recurrenceType === "daily" && watchedValues.weekdaysOnly && isWeekend(currentDate)) {
        currentDate = addDays(currentDate, 1);
        continue;
      }

      // Skip days not in selected days for weekly recurrence
      if (watchedValues.recurrenceType === "weekly" && watchedValues.daysOfWeek && watchedValues.daysOfWeek.length > 0) {
        const dayName = format(currentDate, "EEEE").toLowerCase();
        if (!watchedValues.daysOfWeek.includes(dayName)) {
          currentDate = addDays(currentDate, 1);
          continue;
        }
      }

      count++;

      // Advance to next recurrence
      switch (watchedValues.recurrenceType) {
        case "minute":
          currentDate = addMinutes(currentDate, watchedValues.interval);
          break;
        case "hourly":
          currentDate = addHours(currentDate, watchedValues.interval);
          break;
        case "daily":
          currentDate = addDays(currentDate, watchedValues.interval);
          break;
        case "weekly":
          currentDate = addWeeks(currentDate, watchedValues.interval);
          break;
        case "monthly":
          currentDate = addMonths(currentDate, watchedValues.interval);
          break;
        case "quarterly":
          currentDate = addQuarters(currentDate, watchedValues.interval);
          break;
        case "yearly":
          currentDate = addYears(currentDate, watchedValues.interval);
          break;
      }
    }

    setPreviewCount(count);
  }, [todo.dueDate, watchedValues]);

  const createRecurringTodosMutation = useMutation({
    mutationFn: async (data: RecurrenceFormData) => {
      const response = await apiRequest("POST", `/api/todos/${todo.id}/make-recurring`, {
        ...data,
        endDate: data.endDate?.toISOString(),
      });
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", todo.assigneeId, "todos"] });
      toast({
        title: "Success",
        description: watchedValues.creationStrategy === "all_at_once" 
          ? `Created ${previewCount} recurring todos`
          : "Recurring todo scheduled successfully",
      });
      onClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create recurring todos: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: RecurrenceFormData) => {
    if (!todo.dueDate) {
      toast({
        title: "Error",
        description: "Todo must have a due date to make it recurring",
        variant: "destructive",
      });
      return;
    }
    createRecurringTodosMutation.mutate(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5" />
            Make Todo Recurring
          </DialogTitle>
          <DialogDescription>
            Configure how this todo should repeat over time
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="creationStrategy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Creation Strategy</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="space-y-2"
                    >
                      <div className="flex items-start space-x-2">
                        <RadioGroupItem value="all_at_once" id="all_at_once" />
                        <div>
                          <Label htmlFor="all_at_once" className="font-medium">
                            Create all instances now
                          </Label>
                          <p className="text-sm text-muted-foreground">
                            Generate all recurring todos up to the end date immediately
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start space-x-2">
                        <RadioGroupItem value="spawn_at_due_date" id="spawn_at_due_date" />
                        <div>
                          <Label htmlFor="spawn_at_due_date" className="font-medium">
                            Spawn at due date
                          </Label>
                          <p className="text-sm text-muted-foreground">
                            Create each todo automatically when its due date arrives
                          </p>
                        </div>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="recurrenceType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Frequency</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="minute">Every Minute</SelectItem>
                        <SelectItem value="hourly">Hourly</SelectItem>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="yearly">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="interval"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Interval</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        {...field}
                        onChange={(e) => field.onChange(parseInt(e.target.value))}
                      />
                    </FormControl>
                    <FormDescription>
                      Every {field.value} {watchedValues.recurrenceType}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {watchedValues.recurrenceType === "daily" && (
              <FormField
                control={form.control}
                name="weekdaysOnly"
                render={({ field }) => (
                  <FormItem className="flex items-center space-x-2">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <FormLabel className="!mt-0">Weekdays only (Monday-Friday)</FormLabel>
                  </FormItem>
                )}
              />
            )}

            {watchedValues.recurrenceType === "weekly" && (
              <FormField
                control={form.control}
                name="daysOfWeek"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Days of Week</FormLabel>
                    <div className="grid grid-cols-2 gap-2">
                      {WEEKDAYS.map((day) => (
                        <div key={day.value} className="flex items-center space-x-2">
                          <Checkbox
                            checked={field.value?.includes(day.value)}
                            onCheckedChange={(checked) => {
                              const current = field.value || [];
                              if (checked) {
                                field.onChange([...current, day.value]);
                              } else {
                                field.onChange(current.filter((d) => d !== day.value));
                              }
                            }}
                          />
                          <Label className="text-sm">{day.label}</Label>
                        </div>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="endDate"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>End Date (Optional)</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? (
                            format(field.value, "PPP")
                          ) : (
                            <span>Select end date</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-3" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) =>
                          date < new Date() || date < new Date(todo.dueDate!)
                        }
                        initialFocus
                        className="w-[280px]"
                      />
                    </PopoverContent>
                  </Popover>
                  <FormDescription>
                    Leave empty to continue indefinitely
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchedValues.creationStrategy === "all_at_once" && previewCount > 0 && (
              <div className="rounded-lg bg-muted p-4">
                <p className="text-sm font-medium">
                  This will create {previewCount} recurring todos
                </p>
                {previewCount >= 100 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    (Limited to preview first 100)
                  </p>
                )}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={createRecurringTodosMutation.isPending}
              >
                {createRecurringTodosMutation.isPending 
                  ? "Creating..." 
                  : "Make Recurring"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};