import { prisma } from "@/lib/db";
import { classifyFeedback } from "@/lib/ai";

export async function applyClassification(
  feedbackId: string,
  workspaceId: string,
  classification: Awaited<ReturnType<typeof classifyFeedback>>
) {
  await prisma.feedback.update({
    where: { id: feedbackId },
    data: {
      sentiment: classification.sentiment,
      sentimentScore: classification.sentimentScore,
      featureArea: classification.featureArea
    }
  });

  for (const themeName of classification.themes) {
    const theme = await prisma.theme.upsert({
      where: { workspaceId_name: { workspaceId, name: themeName } },
      update: {},
      create: { name: themeName, workspaceId }
    });

    await prisma.feedbackTheme.upsert({
      where: { feedbackId_themeId: { feedbackId, themeId: theme.id } },
      update: {},
      create: { feedbackId, themeId: theme.id, confidence: 0.9 }
    });
  }
}
