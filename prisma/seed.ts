import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
}
function toVector(text: string) {
  const v: Record<string, number> = {};
  for (const t of tokenize(text)) v[t] = (v[t] || 0) + 1;
  return v;
}

type Sentiment = "POS" | "NEU" | "NEG";

// Hand-labeled demo data: no AI calls needed for seeding, so this is instant,
// free-tier-quota-safe, and guarantees a realistic mixed distribution every
// time. Live feedback added through the app's Inbox form still goes through
// real AI classification — this only replaces the seed dataset.
const FEEDBACK_ITEMS: {
  content: string; channel: string; sentiment: Sentiment; sentimentScore: number;
  featureArea: string; themes: string[];
}[] = [
  { content: "Onboarding took forever — I couldn't figure out how to invite my team.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.6, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "The new dashboard is gorgeous and finally fast. Huge improvement.", channel: "App store review", sentiment: "POS", sentimentScore: 0.8, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "It does the job, but the mobile experience needs work.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "We need SSO support before renewing our contract.", channel: "Sales call note", sentiment: "NEG", sentimentScore: -0.3, featureArea: "SSO Requests", themes: ["SSO Requests"] },
  { content: "Love the new export feature, saved me an hour today.", channel: "Community post", sentiment: "POS", sentimentScore: 0.9, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Billing page keeps timing out when I try to download an invoice.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.7, featureArea: "Billing", themes: ["Billing"] },
  { content: "Search is way too slow when I have more than a few hundred items.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Customer support resolved my ticket in under 10 minutes, impressed.", channel: "Support ticket", sentiment: "POS", sentimentScore: 0.85, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "The app crashed twice today while uploading screenshots.", channel: "App store review", sentiment: "NEG", sentimentScore: -0.8, featureArea: "Stability", themes: ["Stability"] },
  { content: "Really like the new keyboard shortcuts, makes triage much faster.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Productivity", themes: ["Productivity"] },
  { content: "We need bulk-edit for tags, doing it one by one is painful.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.1, featureArea: "Bulk Actions", themes: ["Bulk Actions"] },
  { content: "Great onboarding experience this time, much clearer than before.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.75, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Dark mode has a contrast bug on the settings page.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Would love a Slack integration for daily digest notifications.", channel: "Community post", sentiment: "NEU", sentimentScore: 0.1, featureArea: "Integrations", themes: ["Integrations"] },
  { content: "The pricing page confused me during checkout, not sure which plan I'm on.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "API docs are excellent, integrated in under an hour.", channel: "Community post", sentiment: "POS", sentimentScore: 0.9, featureArea: "Developer Experience", themes: ["Developer Experience"] },
  { content: "Notification emails arrive hours late sometimes.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Notifications", themes: ["Notifications"] },
  { content: "Team loves the new charts, way easier to share with leadership.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.8, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Login keeps logging me out every few hours, very annoying.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.6, featureArea: "Authentication", themes: ["Authentication"] },
  { content: "The CSV import silently dropped a dozen of my rows.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.7, featureArea: "Import", themes: ["Import"] },
  { content: "Customer asked again for a way to export reports as PDF.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Really solid update this month, no complaints.", channel: "App store review", sentiment: "POS", sentimentScore: 0.6, featureArea: "General", themes: ["General Praise"] },
  { content: "Mobile app doesn't support landscape mode, awkward on tablets.", channel: "App store review", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Appreciate how fast the support team responds on chat.", channel: "Community post", sentiment: "POS", sentimentScore: 0.85, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Filters reset every time I navigate away from the page.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Inbox Filters", themes: ["Inbox Filters"] },
  { content: "It works fine, nothing special to report either way.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "General", themes: ["General"] },
  { content: "The export button does nothing when clicked, no error either.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.6, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Please add a way to bulk delete feedback items.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Bulk Actions", themes: ["Bulk Actions"] },
  { content: "Great job on the new theme detection feature, very accurate.", channel: "App store review", sentiment: "POS", sentimentScore: 0.9, featureArea: "Theme Detection", themes: ["Theme Detection"] },
  { content: "Dashboard load times have gotten noticeably slower lately.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Setup checklist made onboarding much smoother than I expected.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.7, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Onboarding emails are helpful but sent too frequently.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.1, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Support quality has really improved this quarter, kudos to the team.", channel: "Sales call note", sentiment: "POS", sentimentScore: 0.8, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Still waiting on SSO — this is the third time we've asked.", channel: "Sales call note", sentiment: "NEG", sentimentScore: -0.5, featureArea: "SSO Requests", themes: ["SSO Requests"] },
  { content: "Search results are much more relevant since the last update.", channel: "Community post", sentiment: "POS", sentimentScore: 0.75, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Pricing tiers aren't clearly explained on the website.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Impressive work overall, the team should be proud.", channel: "App store review", sentiment: "POS", sentimentScore: 0.85, featureArea: "General", themes: ["General Praise"] },
  { content: "Mobile experience improved a lot since the last release.", channel: "App store review", sentiment: "POS", sentimentScore: 0.7, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Nothing major to report, product is stable for our use case.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "General", themes: ["General"] },
  { content: "Export feature is unreliable, fails silently about half the time.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.6, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Really appreciate the transparency in your changelog updates.", channel: "Community post", sentiment: "POS", sentimentScore: 0.65, featureArea: "General", themes: ["General Praise"] },
  { content: "Billing invoice format is confusing for our accounting team.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Billing", themes: ["Billing"] },
  { content: "The theme detection AI mislabeled a few of our tickets.", channel: "Support ticket", sentiment: "NEU", sentimentScore: -0.2, featureArea: "Theme Detection", themes: ["Theme Detection"] },
  { content: "Support quality dropped this week, longer wait times than usual.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Onboarding video tutorials are a nice touch, very clear.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Would like more granular notification preferences.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Notifications", themes: ["Notifications"] },
  { content: "Dashboard customization options are great, exactly what we needed.", channel: "App store review", sentiment: "POS", sentimentScore: 0.85, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Search filters don't persist across sessions, minor annoyance.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Overall satisfied with the product, would recommend to peers.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.6, featureArea: "General", themes: ["General Praise"] },
  { content: "Pricing concerns aside, the core product is genuinely solid.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.1, featureArea: "Pricing", themes: ["Pricing Concerns"] }
];

const CHANNELS_ALL = [...new Set(FEEDBACK_ITEMS.map((i) => i.channel))];

async function main() {
  console.log("Seeding demo workspace...");

  const existing = await prisma.workspace.findFirst({ where: { name: "Acme Analytics (Demo)" } });
  if (existing) {
    console.log("Removing previous demo workspace...");
    await prisma.feedbackTheme.deleteMany({ where: { feedback: { workspaceId: existing.id } } });
    await prisma.embedding.deleteMany({ where: { feedback: { workspaceId: existing.id } } });
    await prisma.report.deleteMany({ where: { workspaceId: existing.id } });
    await prisma.feedback.deleteMany({ where: { workspaceId: existing.id } });
    await prisma.theme.deleteMany({ where: { workspaceId: existing.id } });
    await prisma.user.deleteMany({ where: { workspaceId: existing.id } });
    await prisma.workspace.delete({ where: { id: existing.id } });
  }

  const passwordHash = await bcrypt.hash("Password123!", 10);

  const workspace = await prisma.workspace.create({
    data: {
      name: "Acme Analytics (Demo)",
      users: {
        create: [
          { name: "Ada Admin", email: "admin@demo.loop", passwordHash, role: "ADMIN" },
          { name: "Alex Analyst", email: "analyst@demo.loop", passwordHash, role: "ANALYST" },
          { name: "Vic Viewer", email: "viewer@demo.loop", passwordHash, role: "VIEWER" }
        ]
      }
    }
  });

  console.log("Workspace created:", workspace.id);
  console.log(`Seeding ${FEEDBACK_ITEMS.length} hand-labeled feedback items (no AI calls, instant)...`);

  for (let i = 0; i < FEEDBACK_ITEMS.length; i++) {
    const item = FEEDBACK_ITEMS[i];
    const daysAgo = Math.floor(Math.random() * 30);
    const createdAt = new Date(Date.now() - daysAgo * 86400000);

    const feedback = await prisma.feedback.create({
      data: {
        content: item.content,
        channel: item.channel,
        workspaceId: workspace.id,
        createdAt,
        sentiment: item.sentiment,
        sentimentScore: item.sentimentScore,
        featureArea: item.featureArea
      }
    });

    await prisma.embedding.create({
      data: { feedbackId: feedback.id, vector: JSON.stringify(toVector(item.content)) }
    });

    for (const themeName of item.themes) {
      const theme = await prisma.theme.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: themeName } },
        update: {},
        create: { name: themeName, workspaceId: workspace.id }
      });
      await prisma.feedbackTheme.upsert({
        where: { feedbackId_themeId: { feedbackId: feedback.id, themeId: theme.id } },
        update: {},
        create: { feedbackId: feedback.id, themeId: theme.id, confidence: 1.0 }
      });
    }
  }

  const posCount = FEEDBACK_ITEMS.filter((i) => i.sentiment === "POS").length;
  const negCount = FEEDBACK_ITEMS.filter((i) => i.sentiment === "NEG").length;
  const neuCount = FEEDBACK_ITEMS.filter((i) => i.sentiment === "NEU").length;

  console.log(`Done. Sentiment mix: ${posCount} positive, ${negCount} negative, ${neuCount} neutral.`);
  console.log("Demo logins (password: Password123!):");
  console.log("  Admin:   admin@demo.loop");
  console.log("  Analyst: analyst@demo.loop");
  console.log("  Viewer:  viewer@demo.loop");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());