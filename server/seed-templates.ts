import { db } from "./db";
import { todoTemplates, quizTemplates } from "@shared/schema";
import { eq } from "drizzle-orm";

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

const webwareCertifiedLevel2Questions = [
  {"questionText": "What is the primary benefit of using Conversations – Email Inbox?", "questionType": "multiple_choice" as const, "options": ["It replaces Gmail and Outlook", "It centralizes emails and links them to CRM contacts", "It automates email campaigns", "It blocks spam emails"], "correctAnswer": "It centralizes emails and links them to CRM contacts"},
  {"questionText": "How are emails added into the Conversations Email Inbox?", "questionType": "multiple_choice" as const, "options": ["Manual upload", "Browser extension", "Email forwarding to a unique Webware address", "API integration"], "correctAnswer": "Email forwarding to a unique Webware address"},
  {"questionText": "Emails will appear in Conversations immediately after setting up forwarding — no confirmation required.", "questionType": "true_false" as const, "options": ["True", "False"], "correctAnswer": "False"},
  {"questionText": "What happens to emails once they are inside Conversations?", "questionType": "multiple_choice" as const, "options": ["They stay separate from CRM", "They are auto-deleted after 60 days", "Only admins can view them", "They automatically attach to the correct contact"], "correctAnswer": "They automatically attach to the correct contact"},
  {"questionText": "Which feature helps draft or edit email replies faster?", "questionType": "multiple_choice" as const, "options": ["Email Automations", "Templates", "RIVI \"Write for Me\"", "Business Intelligence"], "correctAnswer": "RIVI \"Write for Me\""},
  {"questionText": "You can port an existing phone number into Webware Phone.", "questionType": "true_false" as const, "options": ["True", "False"], "correctAnswer": "False"},
  {"questionText": "What must be completed before SMS Text can be used?", "questionType": "multiple_choice" as const, "options": ["CRM pipelines must be created", "Webware Phone must be set up first", "Automations must be enabled", "A Knowledge Base must be uploaded"], "correctAnswer": "Webware Phone must be set up first"},
  {"questionText": "Where must the Webware Phone number be added to enable SMS?", "questionType": "multiple_choice" as const, "options": ["Company record", "Payments settings", "Admin/Owner contact phone field in CRM", "Business Intelligence"], "correctAnswer": "Admin/Owner contact phone field in CRM"},
  {"questionText": "What happens after a phone call ends?", "questionType": "multiple_choice" as const, "options": ["Only missed calls are saved", "Nothing is logged", "A task is automatically created", "Call logs, recordings, transcripts, and AI summaries save to CRM"], "correctAnswer": "Call logs, recordings, transcripts, and AI summaries save to CRM"},
  {"questionText": "Webware Phone supports inbound calls only.", "questionType": "true_false" as const, "options": ["True", "False"], "correctAnswer": "False"},
  {"questionText": "Where can QR Codes be created?", "questionType": "multiple_choice" as const, "options": ["Desktop only", "Webware App only", "Website editor", "CRM settings"], "correctAnswer": "Webware App only"},
  {"questionText": "What can a QR Code link to?", "questionType": "multiple_choice" as const, "options": ["Website pages only", "Forms only", "CRM records", "Any URL, site page, or Webware form"], "correctAnswer": "Any URL, site page, or Webware form"},
  {"questionText": "QR Code scans are tracked inside the QR Code Wallet.", "questionType": "true_false" as const, "options": ["True", "False"], "correctAnswer": "True"},
  {"questionText": "What happens when a QR Code links to a Webware Form?", "questionType": "multiple_choice" as const, "options": ["The submission is emailed only", "Data is stored offline", "A contact is added to CRM and a notification is sent", "Nothing is tracked"], "correctAnswer": "A contact is added to CRM and a notification is sent"},
  {"questionText": "Which feature is NOT available on the Webware mobile app?", "questionType": "multiple_choice" as const, "options": ["Managing Conversations", "Viewing CRM contacts", "Editing website pages", "Creating invoices"], "correctAnswer": "Editing website pages"},
  {"questionText": "What must be completed before enabling Live Chat with AI?", "questionType": "multiple_choice" as const, "options": ["Automations", "Knowledge Base upload", "Payments setup", "CRM pipelines"], "correctAnswer": "Knowledge Base upload"},
  {"questionText": "What content should be uploaded to the Knowledge Base?", "questionType": "multiple_choice" as const, "options": ["Random blogs", "Social posts", "ICP and owner bio only", "FAQs, services, help docs, product info"], "correctAnswer": "FAQs, services, help docs, product info"},
  {"questionText": "Once Live Chat AI is enabled, the team can no longer see conversations.", "questionType": "true_false" as const, "options": ["True", "False"], "correctAnswer": "False"},
  {"questionText": "What happens in the CRM when a visitor starts a Live Chat?", "questionType": "multiple_choice" as const, "options": ["A task is created and closed", "The chat is ignored", "The chat attaches to an existing contact or creates a new one", "Only an email notification is sent"], "correctAnswer": "The chat attaches to an existing contact or creates a new one"},
  {"questionText": "Why is the Knowledge Base separate from Business Intelligence (BI)?", "questionType": "multiple_choice" as const, "options": ["BI replaces the Knowledge Base", "Knowledge Base trains Live Chat AI, BI supports RIVI & content creation", "They are duplicates", "BI is only for reporting"], "correctAnswer": "Knowledge Base trains Live Chat AI, BI supports RIVI & content creation"}
];

export async function seedQuizTemplates(): Promise<void> {
  console.log("🔧 Checking quiz templates...");
  
  try {
    const existing = await db.select().from(quizTemplates).where(eq(quizTemplates.isStock, true));
    const webwareExists = existing.some(t => t.title === "Webware Certified – Exam: Level 2");
    
    if (!webwareExists) {
      console.log("📦 Seeding Webware Certified Level 2 quiz template...");
      await db.insert(quizTemplates).values({
        title: "Webware Certified – Exam: Level 2",
        description: "This certification exam covers advanced communication and engagement tools inside the Webware Workspace — from managing Conversations and Phone/SMS, to using QR Codes, the Webware App, and Website Live Chat with AI. Score 80% or higher (at least 16 out of 20 correct) to pass.",
        questions: webwareCertifiedLevel2Questions,
        passingScore: 80,
        isStock: true,
        companyId: null,
        createdBy: null,
      });
      console.log("  ✓ Created stock template: Webware Certified – Exam: Level 2");
    } else {
      console.log("✓ Webware Certified Level 2 template already exists, skipping");
    }
  } catch (error) {
    console.error("❌ Failed to seed quiz templates:", error);
  }
}
