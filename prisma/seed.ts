import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";

const prisma = new PrismaClient();
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const MODEL = "gemini-2.5-flash-lite";

// Gemini's free tier allows ~10 requests/minute. Space out calls so a 40-item
// seed run doesn't get rate-limited (429s).
const DELAY_MS = 6500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
}
function toVector(text: string) {
  const v: Record<string, number> = {};
  for (const t of tokenize(text)) v[t] = (v[t] || 0) + 1;
  return v;
}

const ClassificationSchema = z.object({
  sentiment: z.enum(["POS", "NEU", "NEG"]),
  sentimentScore: z.number().min(-1).max(1),
  themes: z.array(z.string()).min(1),
  featureArea: z.string(),
  rationale: z.string()
});

async function classify(content: string, existingThemes: string[]) {
  const prompt = `Classify this customer feedback. Return ONLY JSON, no markdown fences.
Feedback: """${content}"""
Existing themes (reuse if they fit): ${existingThemes.join(", ") || "(none yet)"}
Shape: {"sentiment":"POS"|"NEU"|"NEG","sentimentScore":number(-1..1),"themes":[string],"featureArea":string,"rationale":string}`;
  try {
    const model = genAI.getGenerativeModel({ model: MODEL });
    const res = await model.generateContent(prompt);
    const text = res.response.text();
    return ClassificationSchema.parse(JSON.parse(text.replace(/```json|```/g, "").trim()));
  } catch (err) {
    console.warn("  (classification fallback used for one item)");
    return {
      sentiment: "NEU" as const, sentimentScore: 0, themes: ["Uncategorized"],
      featureArea: "Uncategorized", rationale: "fallback"
    };
  }
}

const CHANNELS = ["Support ticket", "App store review", "NPS survey", "Sales call note", "Community post"];

// Template feedback lines to generate variety across channels/topics/sentiments.
const TEMPLATES = [
  "Onboarding took forever — I couldn't figure out how to invite my team.",
  "The new dashboard is gorgeous and finally fast. Huge improvement.",
  "It does the job, but the mobile experience needs work.",
  "Prospect wants SSO before they'll sign — third time this month.",
  "Love the new export feature, saved me an hour today.",
  "Billing page keeps timing out when I try to download an invoice.",
  "Search is way too slow when I have more than a few hundred items.",
  "Customer support resolved my ticket in under 10 minutes, impressed.",
  "The app crashed twice today while uploading screenshots.",
  "Really like the new keyboard shortcuts, makes triage much faster.",
  "We need bulk-edit for tags, doing it one by one is painful.",
  "Great onboarding experience this time, much clearer than before.",
  "Dark mode has a contrast bug on the settings page.",
  "Would love a Slack integration for daily digest notifications.",
  "The pricing page is confusing, not sure which plan I'm on.",
  "API docs are excellent, integrated in under an hour.",
  "Notification emails arrive hours late sometimes.",
  "Team loves the new charts, way easier to share with leadership.",
  "Login keeps logging me out every few hours, very annoying.",
  "The CSV import silently dropped a dozen of my rows.",
  "Customer asked again for a way to export reports as PDF.",
  "Really solid update this month, no complaints.",
  "Mobile app doesn't support landscape mode, awkward on tablets.",
  "Appreciate how fast the support team responds on chat.",
  "Filters reset every time I navigate away from the page.",
];

function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function main() {
  console.log("Seeding demo workspace...");

  // If a previous demo workspace exists, remove it first so re-running this
  // script replaces old data instead of creating duplicate workspaces.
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
  console.log("This will take a few minutes due to free-tier rate limiting — that's expected.");

  const themeNames: string[] = [];
  const TOTAL = 40;

  for (let i = 0; i < TOTAL; i++) {
    const content = randomPick(TEMPLATES);
    const channel = randomPick(CHANNELS);
    const daysAgo = Math.floor(Math.random() * 30);
    const createdAt = new Date(Date.now() - daysAgo * 86400000);

    const feedback = await prisma.feedback.create({
      data: { content, channel, workspaceId: workspace.id, createdAt }
    });

    await prisma.embedding.create({
      data: { feedbackId: feedback.id, vector: JSON.stringify(toVector(content)) }
    });

    const classification = await classify(content, themeNames);

    await prisma.feedback.update({
      where: { id: feedback.id },
      data: {
        sentiment: classification.sentiment,
        sentimentScore: classification.sentimentScore,
        featureArea: classification.featureArea
      }
    });

    for (const themeName of classification.themes) {
      if (!themeNames.includes(themeName)) themeNames.push(themeName);
      const theme = await prisma.theme.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: themeName } },
        update: {},
        create: { name: themeName, workspaceId: workspace.id }
      });
      await prisma.feedbackTheme.upsert({
        where: { feedbackId_themeId: { feedbackId: feedback.id, themeId: theme.id } },
        update: {},
        create: { feedbackId: feedback.id, themeId: theme.id, confidence: 0.9 }
      });
    }

    console.log(`Seeded ${i + 1}/${TOTAL}`);
    if (i < TOTAL - 1) await sleep(DELAY_MS);
  }

  console.log("Done. Demo logins (password: Password123!):");
  console.log("  Admin:   admin@demo.loop");
  console.log("  Analyst: analyst@demo.loop");
  console.log("  Viewer:  viewer@demo.loop");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
