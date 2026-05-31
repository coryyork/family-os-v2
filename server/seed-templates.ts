import { db } from "./db";
import { todoTemplates, quizTemplates, meetingAgendas, meetingAgendaSections } from "@shared/schema";
import { eq, and, isNull } from "drizzle-orm";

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

// Default weekly meeting agenda sections (Family Meeting)
const defaultWeeklyAgendaSections = [
  { key: "gratitude", label: "Gratitude & Wins", description: "Share what you're grateful for and celebrate recent family wins", durationMinutes: 5 },
  { key: "scorecard", label: "Family Health Dashboard Review", description: "Review how the family is doing across each area of life", durationMinutes: 5 },
  { key: "goals", label: "Family Priorities Review", description: "Check progress on this quarter's family priorities", durationMinutes: 5 },
  { key: "todos", label: "Commitments Review", description: "Review commitments each family member made", durationMinutes: 5 },
  { key: "issues", label: "Family Challenges", description: "Identify, discuss, and solve challenges together", durationMinutes: 25 },
  { key: "conclude", label: "Next Commitments", description: "Agree on new commitments and rate the meeting", durationMinutes: 5 }
];

// Additional Family OS meeting templates seeded for every team/family
const familyMeetingTemplates: {
  name: string;
  sections: { key: string; label: string; description: string; durationMinutes: number }[];
}[] = [
  {
    name: "Family Vision Session",
    sections: [
      { key: "family_vision", label: "Family Vision (10 Years)", description: "What does success look like for our family? What kind of adults do we want our children to become? What experiences, memories, and traditions do we want to create?", durationMinutes: 30 },
      { key: "core_values", label: "Family Core Values", description: "What values do we want our family to stand for? What values do we want our children to carry for life? Narrow down to our top 5–7 values.", durationMinutes: 25 },
      { key: "marriage_vision", label: "Marriage Vision", description: "What does an amazing marriage look like 10 years from now? What should we intentionally do more of? What does 'thriving' look like for us?", durationMinutes: 20 },
      { key: "family_goals", label: "Family Goals (Next 12 Months)", description: "The most important goals for our family this year — family, financial, health, travel, parenting, and personal.", durationMinutes: 25 },
      { key: "family_priorities", label: "Family Priorities (Next 90 Days)", description: "Identify the top priorities for the next quarter and decide who owns each one.", durationMinutes: 20 },
      { key: "family_rhythms", label: "Family Rhythms", description: "Weekly Family Meeting, Monthly Marriage Meeting, Quarterly Family Planning Session.", durationMinutes: 10 },
      { key: "recap", label: "Recap & Next Steps", description: "Review decisions made, confirm priorities, and schedule the next Family OS session.", durationMinutes: 10 },
    ],
  },
  {
    name: "Marriage Meeting",
    sections: [
      { key: "wins", label: "Wins & Appreciation", description: "Celebrate wins and express appreciation for each other", durationMinutes: 10 },
      { key: "concerns", label: "Challenges & Concerns", description: "Talk through any challenges or concerns openly", durationMinutes: 15 },
      { key: "calendar", label: "Family Calendar & Logistics", description: "Align on the upcoming calendar and household logistics", durationMinutes: 10 },
      { key: "finances", label: "Finances", description: "Review budget, spending, and financial goals", durationMinutes: 10 },
      { key: "connection", label: "Relationship & Connection", description: "Plan date nights and intentional connection time", durationMinutes: 10 },
      { key: "priorities", label: "Next Month Priorities", description: "Decide the top priorities for the month ahead", durationMinutes: 10 },
    ],
  },
  {
    name: "Family Planning Day",
    sections: [
      { key: "review_quarter", label: "Review Last Quarter", description: "Look back at the past quarter — what worked and what didn't", durationMinutes: 20 },
      { key: "celebrate", label: "Celebrate Wins", description: "Celebrate the family's wins and milestones", durationMinutes: 15 },
      { key: "health_dashboard", label: "Review Family Health Dashboard", description: "Review the health of the family across every area", durationMinutes: 20 },
      { key: "family_goals", label: "Review Family Goals", description: "Check progress on the year's family goals", durationMinutes: 20 },
      { key: "new_priorities", label: "Set New Quarterly Priorities", description: "Set the top priorities for the next 90 days and assign owners", durationMinutes: 25 },
      { key: "plan_experiences", label: "Plan Upcoming Experiences & Traditions", description: "Plan trips, adventures, and traditions for the quarter ahead", durationMinutes: 20 },
    ],
  },
];

export async function seedDefaultMeetingAgenda(teamId: number): Promise<void> {
  console.log(`🔧 Checking default meeting agenda for team ${teamId}...`);
  
  try {
    // Check if this team already has any agendas
    const existingAgendas = await db.select().from(meetingAgendas)
      .where(eq(meetingAgendas.teamId, teamId));
    
    if (existingAgendas.length > 0) {
      console.log(`✓ Team ${teamId} already has ${existingAgendas.length} agenda(s), skipping seed`);
      return;
    }
    
    console.log(`📦 Seeding default Family Meeting agenda for team ${teamId}...`);
    
    // Create the default agenda
    const [newAgenda] = await db.insert(meetingAgendas).values({
      teamId,
      name: "Family Meeting",
      isDefault: true,
    }).returning();
    
    // Create sections for the agenda
    for (let i = 0; i < defaultWeeklyAgendaSections.length; i++) {
      const section = defaultWeeklyAgendaSections[i];
      await db.insert(meetingAgendaSections).values({
        agendaId: newAgenda.id,
        sectionKey: section.key,
        label: section.label,
        title: section.label, // Required field - use label as title
        description: section.description,
        durationMinutes: section.durationMinutes,
        sortOrder: i,
      });
    }
    
    console.log(`  ✓ Created default agenda with ${defaultWeeklyAgendaSections.length} sections`);
  } catch (error) {
    console.error(`❌ Failed to seed meeting agenda for team ${teamId}:`, error);
  }
}

// Seed the additional Family OS meeting templates (Vision Session, Marriage
// Meeting, Family Planning Day) for every team. Idempotent: only creates a
// template for a team if one with the same name doesn't already exist.
export async function seedFamilyMeetingTemplatesForAllTeams(): Promise<void> {
  console.log("🔧 Checking Family OS meeting templates for all teams...");

  try {
    const { teams } = await import("@shared/schema");
    const allTeams = await db.select().from(teams);

    let createdCount = 0;
    for (const team of allTeams) {
      const existing = await db.select().from(meetingAgendas)
        .where(eq(meetingAgendas.teamId, team.id));
      const existingNames = new Set(existing.map(a => a.name));

      for (const template of familyMeetingTemplates) {
        if (existingNames.has(template.name)) continue;

        const [agenda] = await db.insert(meetingAgendas).values({
          teamId: team.id,
          name: template.name,
          isDefault: false,
        }).returning();

        for (let i = 0; i < template.sections.length; i++) {
          const section = template.sections[i];
          await db.insert(meetingAgendaSections).values({
            agendaId: agenda.id,
            sectionKey: section.key,
            label: section.label,
            title: section.label,
            description: section.description,
            durationMinutes: section.durationMinutes,
            sortOrder: i,
          });
        }
        createdCount++;
      }
    }

    if (createdCount > 0) {
      console.log(`✓ Created ${createdCount} Family OS meeting template(s) across teams`);
    } else {
      console.log("✓ All teams already have Family OS meeting templates");
    }
  } catch (error) {
    console.error("❌ Failed to seed Family OS meeting templates:", error);
  }
}

// Seed default agenda for all teams that don't have one
export async function seedDefaultMeetingAgendasForAllTeams(): Promise<void> {
  console.log("🔧 Checking default meeting agendas for all teams...");
  
  try {
    // Get all teams
    const { teams } = await import("@shared/schema");
    const allTeams = await db.select().from(teams);
    
    // Get all teams that already have agendas
    const teamsWithAgendas = await db.select({ teamId: meetingAgendas.teamId })
      .from(meetingAgendas);
    const teamsWithAgendaIds = new Set(teamsWithAgendas.map(t => t.teamId));
    
    // Filter to teams without agendas
    const teamsNeedingAgenda = allTeams.filter(t => !teamsWithAgendaIds.has(t.id));
    
    if (teamsNeedingAgenda.length === 0) {
      // Check if any existing agendas are missing sections
      await fixAgendasMissingSections();
      console.log("✓ All teams already have meeting agendas");
      return;
    }
    
    console.log(`📦 Seeding agendas for ${teamsNeedingAgenda.length} teams...`);
    
    for (const team of teamsNeedingAgenda) {
      await seedDefaultMeetingAgenda(team.id);
    }
    
    console.log("✓ Default meeting agendas seeded for all teams");
  } catch (error) {
    console.error("❌ Failed to seed meeting agendas:", error);
  }
}

// Fix existing agendas that have no sections
async function fixAgendasMissingSections(): Promise<void> {
  try {
    // Get all agendas
    const allAgendas = await db.select().from(meetingAgendas);
    
    for (const agenda of allAgendas) {
      // Check if this agenda has any sections
      const sections = await db.select().from(meetingAgendaSections)
        .where(eq(meetingAgendaSections.agendaId, agenda.id));
      
      if (sections.length === 0) {
        console.log(`  📦 Adding sections to agenda "${agenda.name}" (${agenda.id})...`);
        
        // Create sections for the agenda
        for (let i = 0; i < defaultWeeklyAgendaSections.length; i++) {
          const section = defaultWeeklyAgendaSections[i];
          await db.insert(meetingAgendaSections).values({
            agendaId: agenda.id,
            sectionKey: section.key,
            label: section.label,
            title: section.label,
            description: section.description,
            durationMinutes: section.durationMinutes,
            sortOrder: i,
          });
        }
        
        console.log(`  ✓ Added ${defaultWeeklyAgendaSections.length} sections to agenda`);
      }
    }
  } catch (error) {
    console.error("❌ Failed to fix agendas missing sections:", error);
  }
}
