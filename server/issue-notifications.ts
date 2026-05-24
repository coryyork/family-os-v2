import { storage } from "./storage";
import { sendIssueCreatedEmail } from "./email";
import type { Issue } from "@shared/schema";

interface IssueCreator {
  id: string;
  name?: string | null;
  username?: string | null;
  companyId?: string | null;
}

export async function notifyTeamOnIssueCreated(
  issue: Issue,
  creator: IssueCreator,
): Promise<void> {
  try {
    const settings = await storage.getTeamIssueSettings(issue.teamId);
    if (!settings.notifyOnIssueCreated || settings.recipientUserIds.length === 0) {
      return;
    }

    const team = await storage.getTeam(issue.teamId);
    const creatorName = creator.name || creator.username || "Someone";
    const teamName = team?.name || "your team";

    await Promise.allSettled(
      settings.recipientUserIds
        .filter((recipientId) => recipientId !== creator.id)
        .map(async (recipientId) => {
          try {
            const recipient = await storage.getUser(recipientId);
            if (!recipient) return;

            const recipientCompanyId = (recipient as any).companyId;
            const targetCompanyId = team?.companyId || creator.companyId;
            if (targetCompanyId && recipientCompanyId !== targetCompanyId) {
              const belongs = await storage.isUserInCompany(
                recipientId,
                targetCompanyId,
              );
              if (!belongs) return;
            }

            await Promise.allSettled([
              storage
                .followEntity(recipientId, "issue", issue.id)
                .catch((e) => console.error("Auto-follow recipient failed:", e)),
              storage
                .createNotification({
                  userId: recipientId,
                  type: "issue_created",
                  title: `New issue: ${issue.title}`,
                  message: `${creatorName} created a new issue on ${teamName}`,
                  relatedEntityId: issue.id,
                  relatedEntityType: "issue",
                  read: false,
                })
                .catch((e) =>
                  console.error("Create issue_created notification failed:", e),
                ),
              (async () => {
                const recipientEmail =
                  (recipient as any).email || (recipient as any).username;
                if (
                  recipientEmail &&
                  typeof recipientEmail === "string" &&
                  recipientEmail.includes("@") &&
                  (recipient as any).emailNotificationsEnabled !== false
                ) {
                  try {
                    await sendIssueCreatedEmail(
                      recipientEmail,
                      (recipient as any).name || "there",
                      issue.title,
                      issue.id,
                      teamName,
                      creatorName,
                      issue.description,
                    );
                  } catch (e) {
                    console.error("Send issue_created email failed:", e);
                  }
                }
              })(),
            ]);
          } catch (e) {
            console.error(
              `Issue auto-notify failed for recipient ${recipientId}:`,
              e,
            );
          }
        }),
    );
  } catch (settingsError) {
    console.error(
      "Failed to apply team issue settings auto-notify:",
      settingsError,
    );
  }
}
