import { storage } from "./storage";
import type { User, Team, Todo, Goal, Issue, Headline, TimeEntry } from "@shared/schema";

// Helper function to validate assignee ID
async function validateAssigneeId(assigneeId: string | undefined, defaultUserId: string, storage: any): Promise<string> {
  // If no assigneeId provided or if it's a placeholder, use the default user
  if (!assigneeId || assigneeId === "your_user_id" || assigneeId === "cory_york" || !assigneeId.includes("-")) {
    return defaultUserId;
  }
  
  // Check if the provided assigneeId exists in the database
  try {
    const user = await storage.getUser(assigneeId);
    if (user) {
      return assigneeId;
    }
  } catch (error) {
    // User doesn't exist, fall back to default
  }
  
  return defaultUserId;
}

export interface ToolFunction {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
  execute: (params: any, context: { userId: string; companyId: string }) => Promise<any>;
}

export const aiToolFunctions: ToolFunction[] = [
  // Goals - Read/Write
  {
    name: "list_goals",
    description: "List all goals for the user's teams",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional team ID to filter goals" }
      }
    },
    execute: async (params, context) => {
      if (params.teamId) {
        return await storage.getGoalsByTeam(params.teamId);
      }
      return await storage.getGoalsByAllTeams(context.userId);
    }
  },
  
  {
    name: "create_goal",
    description: "Create a new goal",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Goal title" },
        description: { type: "string", description: "Goal description" },
        teamId: { type: "string", description: "Team ID for the goal" },
        dueDate: { type: "string", description: "Due date in ISO format" },
        priority: { type: "string", enum: ["company", "team", "personal"] }
      },
      required: ["title", "teamId"]
    },
    execute: async (params, context) => {
      return await storage.createGoal({
        title: params.title,
        description: params.description,
        teamId: params.teamId,
        dueDate: params.dueDate ? new Date(params.dueDate) : null,
        priority: params.priority || "personal",
        assigneeId: context.userId
      });
    }
  },
  
  {
    name: "update_goal",
    description: "Update an existing goal",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "Goal ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            progress: { type: "number", minimum: 0, maximum: 100 },
            status: { type: "string", enum: ["on_track", "off_track", "completed", "failed", "cancelled", "archived"] }
          }
        }
      },
      required: ["goalId", "updates"]
    },
    execute: async (params, context) => {
      return await storage.updateGoal(params.goalId, params.updates);
    }
  },
  
  // Todos - Read/Write
  {
    name: "list_todos",
    description: "LIST ALL TODOS - MANDATORY before updating todos. Use this to find todo IDs by title or see all todos. Always call this first when user asks to update, complete, or change a todo.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional team ID to filter todos" },
        assigneeId: { type: "string", description: "Optional assignee ID to filter todos" }
      }
    },
    execute: async (params, context) => {
      if (params.teamId) {
        return await storage.getTodosByTeam(params.teamId);
      }
      if (params.assigneeId) {
        return await storage.getUserTodos(params.assigneeId);
      }
      return await storage.getUserTodos(context.userId);
    }
  },
  
  {
    name: "create_todo",
    description: "CREATE A TODO TASK - MANDATORY TOOL. Use this tool whenever user says 'create', 'add', 'make', or 'new' followed by 'todo', 'task', or similar. DO NOT respond with text - CALL THIS TOOL.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Todo title" },
        description: { type: "string", description: "Todo description" },
        teamId: { type: "string", description: "Team ID or team name for the todo (optional - will use user's default team if not specified). You can use team names like 'leadership', 'development', etc." },
        assigneeId: { type: "string", description: "User ID to assign the todo to" },
        dueDate: { type: "string", description: "Due date in ISO format" },
        priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority (1=highest, 5=lowest)" },
        goalId: { type: "string", description: "Optional associated goal ID" },
        recurrenceType: { type: "string", enum: ["none", "daily", "weekly", "monthly", "yearly"] }
      },
      required: ["title"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        console.error("create_todo: Missing userId in context");
        throw new Error("User authentication required");
      }

      let teamId = params.teamId;
      // Always get user's teams to ensure we use valid team IDs
      const userTeams = await storage.getUserTeams(context.userId);
      if (!userTeams || userTeams.length === 0) {
        console.error(`create_todo: No teams available for user ${context.userId}`);
        throw new Error("No team available for user");
      }
      
      // If no teamId provided or if it's a placeholder/invalid ID, try to find team by name or use user's first team
      if (!teamId || teamId === "your_team_id" || teamId.startsWith("team_") || !userTeams.find(t => t.id === teamId)) {
        // If teamId looks like a team name (not a UUID), try to find it by name
        if (teamId && !teamId.includes("-") && teamId !== "your_team_id") {
          const teamByName = userTeams.find(t => t.name.toLowerCase().includes(teamId.toLowerCase()));
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`create_todo: Found team by name "${teamId}" -> ${teamByName.id} for user ${context.userId}`);
          } else {
            teamId = userTeams[0].id;
            console.log(`create_todo: Team name "${teamId}" not found, using default team ${teamId} for user ${context.userId}`);
          }
        } else {
          teamId = userTeams[0].id;
          console.log(`create_todo: Using default team ${teamId} for user ${context.userId}`);
        }
      }

      try {
        const todo = await storage.createTodo({
          title: params.title,
          description: params.description,
          teamId: teamId,
          assigneeId: await validateAssigneeId(params.assigneeId, context.userId, storage),
          createdBy: context.userId,
          dueDate: params.dueDate ? new Date(params.dueDate) : null,
          priority: params.priority || "3",
          goalId: params.goalId,
          recurrenceType: params.recurrenceType || "none"
        });
        
        console.log(`create_todo: Successfully created todo "${params.title}" for user ${context.userId}`);
        return todo;
      } catch (error) {
        console.error("create_todo: Error creating todo:", error);
        throw error;
      }
    }
  },

  {
    name: "find_and_close_todo",
    description: "FIND AND CLOSE TODO IN ONE OPERATION - Use this when user asks to close/complete/mark done a todo by name. This tool finds the todo by title and closes it automatically, solving the common issue where only list_todos is called but update_todo is not.",
    parameters: {
      type: "object",
      properties: {
        todoTitle: { type: "string", description: "The title or partial title of the todo to find and close" }
      },
      required: ["todoTitle"]
    },
    execute: async (params, context) => {
      try {
        console.log(`🔍 find_and_close_todo: Searching for "${params.todoTitle}" for user ${context.userId}`);
        
        // Get all user todos
        const todos = await storage.getUserTodos(context.userId);
        console.log(`🔍 find_and_close_todo: Found ${todos.length} total todos`);
        
        // Log open todos for debugging
        const openTodos = todos.filter((todo: any) => todo.status !== 'completed');
        console.log(`🔍 find_and_close_todo: Open todos:`, openTodos.map((t: any) => `"${t.title}" (${t.status})`));
        
        // Find todo by partial title match (case insensitive)
        const searchTerm = params.todoTitle.toLowerCase();
        console.log(`🔍 find_and_close_todo: Searching for todos containing: "${searchTerm}"`);
        
        const todoToClose = todos.find((todo: any) => 
          todo.title.toLowerCase().includes(searchTerm) && 
          todo.status !== 'completed'
        );
        
        if (!todoToClose) {
          console.log(`❌ find_and_close_todo: No open todo found with title containing: "${params.todoTitle}"`);
          throw new Error(`No open todo found with title containing: "${params.todoTitle}"`);
        }
        
        console.log(`✅ find_and_close_todo: Found todo to close: "${todoToClose.title}" (ID: ${todoToClose.id})`);
        
        // Close the todo
        const result = await storage.updateTodo(todoToClose.id, { status: "completed" });
        console.log(`✅ find_and_close_todo: Successfully closed todo: "${todoToClose.title}"`);
        
        return {
          success: true,
          message: `Successfully closed todo: "${todoToClose.title}"`,
          todo: { ...todoToClose, status: "completed" },
          title: todoToClose.title
        };
      } catch (error) {
        console.log(`❌ find_and_close_todo: Error:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred',
          title: 'Error'
        };
      }
    }
  },
  
  {
    name: "update_todo",
    description: "UPDATE TODO STATUS AND PRIORITY - CRITICAL: Use the actual UUID from list_todos result as todoId, NEVER use todo titles. Use this tool to change todo status (not_started, in_progress, completed, on_hold, blocked) or priority (1=Critical, 2=High, 3=Medium, 4=Low, 5=Lowest). ALWAYS use this tool when user wants to mark todo as done, complete, change priority, or update status.",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string", description: "New title for the todo" },
            description: { type: "string", description: "New description for the todo" },
            status: { type: "string", enum: ["not_started", "in_progress", "completed", "on_hold", "blocked"], description: "Todo status: not_started, in_progress, completed, on_hold, blocked" },
            priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority level: 1=Critical, 2=High, 3=Medium, 4=Low, 5=Lowest" },
            assigneeId: { type: "string", description: "User ID to assign the todo to" }
          }
        }
      },
      required: ["todoId", "updates"]
    },
    execute: async (params, context) => {
      return await storage.updateTodo(params.todoId, params.updates);
    }
  },
  
  // Issues - Read/Write
  {
    name: "list_issues",
    description: "List issues for a team",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Team ID to filter issues" }
      },
      required: ["teamId"]
    },
    execute: async (params, context) => {
      return await storage.getIssuesByTeam(params.teamId);
    }
  },
  
  {
    name: "create_issue",
    description: "Create a new issue",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Issue title" },
        description: { type: "string", description: "Issue description" },
        teamId: { type: "string", description: "Team ID for the issue" },
        priority: { type: "string", enum: ["1", "2", "3", "4", "5"] },
        assigneeId: { type: "string", description: "User ID to assign the issue to" }
      },
      required: ["title", "teamId"]
    },
    execute: async (params, context) => {
      return await storage.createIssue({
        title: params.title,
        description: params.description,
        teamId: params.teamId,
        priority: params.priority || "3",
        assigneeId: params.assigneeId,
        reporterId: context.userId
      });
    }
  },
  
  {
    name: "update_issue",
    description: "Update an existing issue",
    parameters: {
      type: "object",
      properties: {
        issueId: { type: "string", description: "Issue ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            status: { type: "string", enum: ["open", "in_progress", "resolved", "cancelled"] },
            priority: { type: "string", enum: ["1", "2", "3", "4", "5"] },
            assigneeId: { type: "string" }
          }
        }
      },
      required: ["issueId", "updates"]
    },
    execute: async (params, context) => {
      return await storage.updateIssue(params.issueId, params.updates);
    }
  },
  
  // Headlines - Read/Write
  {
    name: "list_headlines",
    description: "List headlines for the user's teams",
    parameters: {
      type: "object",
      properties: {
        includeArchived: { type: "boolean", description: "Include archived headlines" }
      }
    },
    execute: async (params, context) => {
      const teams = await storage.getUserTeams(context.userId);
      const teamIds = teams.map(t => t.id);
      return await storage.getHeadlines(teamIds, params.includeArchived);
    }
  },
  
  {
    name: "create_headline",
    description: "Create a new headline",
    parameters: {
      type: "object",
      properties: {
        content: { type: "string", description: "Headline content" },
        teamId: { type: "string", description: "Team ID for the headline" },
        priority: { type: "string", enum: ["good", "neutral", "bad"] }
      },
      required: ["content", "teamId"]
    },
    execute: async (params, context) => {
      return await storage.createHeadline({
        title: params.content,
        teamIds: [params.teamId],
        status: params.priority === "good" ? "active" : params.priority === "bad" ? "active" : "active",
        description: params.priority ? `Priority: ${params.priority}` : undefined
      }, context.userId);
    }
  },
  
  // Time Tracking - Read/Write
  {
    name: "start_timer",
    description: "Start tracking time for a todo",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to track time for" },
        description: { type: "string", description: "Optional description of work" }
      },
      required: ["todoId"]
    },
    execute: async (params, context) => {
      return await storage.startTimer(context.userId, params.todoId, params.description);
    }
  },
  
  {
    name: "stop_timer",
    description: "Stop tracking time for a todo",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to stop tracking" }
      },
      required: ["todoId"]
    },
    execute: async (params, context) => {
      return await storage.stopTimer(context.userId, params.todoId);
    }
  },
  
  {
    name: "list_time_entries",
    description: "List time entries for the user",
    parameters: {
      type: "object",
      properties: {
        startDate: { type: "string", description: "Start date in ISO format" },
        endDate: { type: "string", description: "End date in ISO format" }
      }
    },
    execute: async (params, context) => {
      return await storage.getAllTimeEntries(context.companyId, {
        userId: context.userId,
        startDate: params.startDate,
        endDate: params.endDate
      });
    }
  },
  
  // Teams - Read only
  {
    name: "list_teams",
    description: "List all teams the user belongs to",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      return await storage.getUserTeams(context.userId);
    }
  },
  
  {
    name: "get_team_members",
    description: "Get members of a specific team",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Team ID to get members for" }
      },
      required: ["teamId"]
    },
    execute: async (params, context) => {
      return await storage.getTeamMembers(params.teamId);
    }
  },
  
  // Directory - Read only
  {
    name: "list_company_users",
    description: "List all users in the company",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      return await storage.getUsersByCompany(context.companyId);
    }
  },
  
  {
    name: "get_user_stats",
    description: "Get statistics for a user",
    parameters: {
      type: "object",
      properties: {
        userId: { type: "string", description: "User ID to get stats for (defaults to current user)" }
      }
    },
    execute: async (params, context) => {
      const userId = params.userId || context.userId;
      return await storage.getUserStats(userId);
    }
  },
  
  // Accountability Chart - Read only
  {
    name: "get_org_chart",
    description: "Get the organizational chart for the company",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      return await storage.getOrgChartSeatsByCompany(context.companyId);
    }
  },
  
  // Dashboard Stats - Read only
  {
    name: "get_dashboard_stats",
    description: "Get dashboard statistics for a team or all teams",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Team ID (use 'ALL' for all teams)" }
      }
    },
    execute: async (params, context) => {
      if (params.teamId === "ALL") {
        return await storage.getDashboardStatsForAllTeams(context.userId);
      }
      const teams = await storage.getUserTeams(context.userId);
      const teamId = params.teamId || teams[0]?.id;
      return await storage.getDashboardStats(teamId);
    }
  }
];

// Helper function to get tool definitions for OpenAI Chat Completions API
export function getToolDefinitions() {
  return aiToolFunctions.map(tool => ({
    type: "function" as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters
    }
  }));
}

// Helper function to get tool definitions for OpenAI Realtime API (flatter format)
export function getRealtimeToolDefinitions() {
  return aiToolFunctions.map(tool => ({
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters
  }));
}

// Helper function to execute a tool
export async function executeTool(
  toolName: string,
  params: any,
  context: { userId: string; companyId: string }
) {
  const tool = aiToolFunctions.find(t => t.name === toolName);
  if (!tool) {
    throw new Error(`Tool ${toolName} not found`);
  }
  
  try {
    return await tool.execute(params, context);
  } catch (error) {
    console.error(`Error executing tool ${toolName}:`, error);
    throw error;
  }
}