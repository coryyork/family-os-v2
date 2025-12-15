import { db } from "./db";
import { todoTemplates } from "@shared/schema";

const defaultTemplates = [
  {
    slug: "ice-framework",
    name: "ICE Framework",
    description: "Collaborative brainstorming with Impact, Confidence, and Ease scoring for prioritization",
    icon: "Lightbulb",
    category: "productivity",
    configSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              text: { type: "string" },
              completed: { type: "boolean" }
            }
          }
        }
      }
    },
    sortOrder: 1
  },
  {
    slug: "meeting-notes",
    name: "Meeting Notes",
    description: "Structured area for agenda, discussion points, and action items",
    icon: "Users",
    category: "collaboration",
    configSchema: {
      type: "object",
      properties: {
        agenda: { type: "string" },
        attendees: { type: "array" },
        discussionPoints: { type: "array" },
        actionItems: { type: "array" },
        decisions: { type: "string" }
      }
    },
    sortOrder: 2
  },
  {
    slug: "metric-tracker",
    name: "Metric Tracker",
    description: "Track a single KPI with target vs current values",
    icon: "TrendingUp",
    category: "analytics",
    configSchema: {
      type: "object",
      properties: {
        metricName: { type: "string" },
        targetValue: { type: "number" },
        currentValue: { type: "number" },
        unit: { type: "string" },
        notes: { type: "string" }
      }
    },
    sortOrder: 3
  },
  {
    slug: "ai-assistant",
    name: "AI Prompt Assistant",
    description: "Get AI-powered suggestions and assistance for this task",
    icon: "Sparkles",
    category: "ai",
    configSchema: {
      type: "object",
      properties: {
        prompts: { type: "array" },
        responses: { type: "array" },
        context: { type: "string" }
      }
    },
    sortOrder: 4
  },
  {
    slug: "ai-research-agent",
    name: "AI Research Agent",
    description: "Use AI to search the web, research topics, and analyze your attached files for answers with citations",
    icon: "Globe",
    category: "ai",
    configSchema: {
      type: "object",
      properties: {
        includeAttachments: { type: "boolean", default: true }
      }
    },
    sortOrder: 5
  },
  {
    slug: "checklist",
    name: "Checklist",
    description: "Simple checklist to track sub-tasks and items that need to be completed",
    icon: "ListChecks",
    category: "productivity",
    configSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              text: { type: "string" },
              completed: { type: "boolean" }
            }
          },
          default: []
        }
      }
    },
    sortOrder: 6
  },
  {
    slug: "voting",
    name: "Team Voting",
    description: "Create polls and let team members vote on options. Great for decisions, prioritization, or quick polls.",
    icon: "Vote",
    category: "collaboration",
    configSchema: {
      type: "object",
      properties: {
        allowNewOptions: { 
          type: "boolean", 
          default: true,
          description: "Allow anyone to add new voting options"
        },
        multipleVotes: {
          type: "boolean",
          default: false,
          description: "Allow voting for multiple options"
        }
      }
    },
    sortOrder: 7
  },
  {
    slug: "nano-banana",
    name: "Nano Banana",
    description: "Generate AI-powered images for your todo using Gemini 2.5 Flash. Great for visual content, mockups, and illustrations.",
    icon: "ImagePlus",
    category: "ai",
    configSchema: {
      type: "object",
      properties: {
        generatedImages: {
          type: "array",
          items: {
            type: "object",
            properties: {
              url: { type: "string" },
              prompt: { type: "string" },
              createdAt: { type: "string" }
            }
          },
          default: []
        }
      }
    },
    sortOrder: 8
  },
  {
    slug: "content-creation-framework",
    name: "Content Creation Framework",
    description: "AI-powered presentation generator that creates structured content slides based on your outcome goal.",
    icon: "Presentation",
    category: "ai",
    configSchema: {
      type: "object",
      properties: {
        outcomeGoal: { type: "string" },
        slides: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              content: { type: "string" },
              imagePrompt: { type: "string" }
            }
          },
          default: []
        }
      }
    },
    sortOrder: 9
  },
  {
    slug: "quiz",
    name: "Quiz",
    description: "Create quizzes with multiple choice, true/false, and text questions. Share publicly for anyone to take.",
    icon: "ClipboardList",
    category: "collaboration",
    configSchema: {
      type: "object",
      properties: {}
    },
    sortOrder: 10
  }
];

export async function seedTodoTemplates(): Promise<void> {
  console.log("🔧 Checking todo templates...");
  
  try {
    const existingTemplates = await db.select().from(todoTemplates);
    
    if (existingTemplates.length === 0) {
      console.log("📦 No templates found, seeding default templates...");
      
      for (const template of defaultTemplates) {
        await db.insert(todoTemplates).values({
          slug: template.slug,
          name: template.name,
          description: template.description,
          icon: template.icon,
          category: template.category,
          configSchema: template.configSchema,
          sortOrder: template.sortOrder,
          isActive: true
        });
        console.log(`  ✓ Created template: ${template.name}`);
      }
      
      console.log("✅ Todo templates seeded successfully");
    } else {
      console.log(`✓ Found ${existingTemplates.length} existing templates, skipping seed`);
      
      for (const template of defaultTemplates) {
        const exists = existingTemplates.some(t => t.slug === template.slug);
        if (!exists) {
          await db.insert(todoTemplates).values({
            slug: template.slug,
            name: template.name,
            description: template.description,
            icon: template.icon,
            category: template.category,
            configSchema: template.configSchema,
            sortOrder: template.sortOrder,
            isActive: true
          });
          console.log(`  ✓ Added missing template: ${template.name}`);
        }
      }
    }
  } catch (error) {
    console.error("❌ Failed to seed todo templates:", error);
  }
}
