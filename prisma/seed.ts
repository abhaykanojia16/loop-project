import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Retry a database call once after a short delay if the connection drops
// mid-run (Neon's free tier occasionally has brief connection hiccups).
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (err?.code === "P1001") {
      console.log("  (connection dropped, retrying in 3s...)");
      await sleep(3000);
      return await fn();
    }
    throw err;
  }
}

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
  { content: "Pricing concerns aside, the core product is genuinely solid.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.1, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Pricing concerns aside, the core product is genuinely solid.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.1, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Finally got SSO working with your team's help, thank you.", channel: "Sales call note", sentiment: "POS", sentimentScore: 0.7, featureArea: "SSO Requests", themes: ["SSO Requests"] },
  { content: "Export feature now works reliably after the last patch.", channel: "Support ticket", sentiment: "POS", sentimentScore: 0.7, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Onboarding checklist is missing a step for API key setup.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Mobile app battery drain has improved noticeably.", channel: "App store review", sentiment: "POS", sentimentScore: 0.6, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Support ticket sat unanswered for three days, very disappointing.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.8, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Dashboard widgets are customizable now, exactly what we asked for.", channel: "Community post", sentiment: "POS", sentimentScore: 0.8, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Billing cycle dates are confusing when upgrading mid-month.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Billing", themes: ["Billing"] },
  { content: "Search autocomplete is a nice addition, saves time.", channel: "Community post", sentiment: "POS", sentimentScore: 0.65, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "App crashed on startup after the latest update.", channel: "App store review", sentiment: "NEG", sentimentScore: -0.85, featureArea: "Stability", themes: ["Stability"] },
  { content: "Keyboard shortcuts list would be helpful in the docs.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Productivity", themes: ["Productivity"] },
  { content: "Bulk tagging finally shipped, huge time saver for our team.", channel: "Community post", sentiment: "POS", sentimentScore: 0.85, featureArea: "Bulk Actions", themes: ["Bulk Actions"] },
  { content: "Onboarding flow skipped a required field without warning.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Dark mode looks great across every page now.", channel: "App store review", sentiment: "POS", sentimentScore: 0.75, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Slack integration works but notifications are delayed by minutes.", channel: "Support ticket", sentiment: "NEU", sentimentScore: -0.2, featureArea: "Integrations", themes: ["Integrations"] },
  { content: "Enterprise pricing tier isn't listed anywhere on the site.", channel: "Sales call note", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Webhook documentation is thorough and easy to follow.", channel: "Community post", sentiment: "POS", sentimentScore: 0.8, featureArea: "Developer Experience", themes: ["Developer Experience"] },
  { content: "Digest emails are exactly the right frequency now.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.6, featureArea: "Notifications", themes: ["Notifications"] },
  { content: "Session timeout is too short, logs me out mid-task.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Authentication", themes: ["Authentication"] },
  { content: "CSV import handled special characters correctly this time.", channel: "Support ticket", sentiment: "POS", sentimentScore: 0.6, featureArea: "Import", themes: ["Import"] },
  { content: "Client wants a Salesforce integration before signing.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Integrations", themes: ["Integrations"] },
  { content: "Really happy with the platform overall, easy to recommend.", channel: "App store review", sentiment: "POS", sentimentScore: 0.7, featureArea: "General", themes: ["General Praise"] },
  { content: "Tablet layout still feels like a stretched phone view.", channel: "App store review", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Support agent went above and beyond to fix our issue.", channel: "Community post", sentiment: "POS", sentimentScore: 0.9, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Advanced filters don't combine well with saved views.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Inbox Filters", themes: ["Inbox Filters"] },
  { content: "It's fine for basic use, nothing stands out yet.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "General", themes: ["General"] },
  { content: "Report export finally supports PDF, thank you for adding it.", channel: "Community post", sentiment: "POS", sentimentScore: 0.75, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Bulk delete is still missing from the roadmap.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.1, featureArea: "Bulk Actions", themes: ["Bulk Actions"] },
  { content: "Theme detection nailed every ticket we tested this week.", channel: "Community post", sentiment: "POS", sentimentScore: 0.85, featureArea: "Theme Detection", themes: ["Theme Detection"] },
  { content: "Dashboard felt sluggish after adding more than 500 items.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "New hire onboarding took half the time this round.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.75, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Onboarding reminders are a bit too frequent for our taste.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.1, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Support team resolved a tricky billing dispute fairly.", channel: "Sales call note", sentiment: "POS", sentimentScore: 0.7, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Still no timeline on SSO after multiple follow-ups.", channel: "Sales call note", sentiment: "NEG", sentimentScore: -0.6, featureArea: "SSO Requests", themes: ["SSO Requests"] },
  { content: "Search now handles typos gracefully, great improvement.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Annual plan pricing wasn't disclosed until checkout.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.45, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Fantastic product, our whole team switched over happily.", channel: "App store review", sentiment: "POS", sentimentScore: 0.9, featureArea: "General", themes: ["General Praise"] },
  { content: "Mobile push notifications don't match in-app settings.", channel: "App store review", sentiment: "NEG", sentimentScore: -0.35, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Nothing to complain about, does exactly what we need.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.05, featureArea: "General", themes: ["General"] },
  { content: "Export to PDF fails silently on large reports.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.55, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "Appreciate the detailed changelog with every release.", channel: "Community post", sentiment: "POS", sentimentScore: 0.6, featureArea: "General", themes: ["General Praise"] },
  { content: "Invoice line items don't match our purchase order.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Billing", themes: ["Billing"] },
  { content: "AI classification mislabeled a sarcastic review as positive.", channel: "Support ticket", sentiment: "NEU", sentimentScore: -0.2, featureArea: "Theme Detection", themes: ["Theme Detection"] },
  { content: "Response times from support have slipped this month.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.45, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Loved the new interactive onboarding walkthrough.", channel: "Community post", sentiment: "POS", sentimentScore: 0.75, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Would like per-project notification muting.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "Notifications", themes: ["Notifications"] },
  { content: "New color themes for the dashboard look sharp.", channel: "App store review", sentiment: "POS", sentimentScore: 0.7, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Search results ignore quoted exact-phrase queries.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Solid platform, minor rough edges but overall good.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.5, featureArea: "General", themes: ["General Praise"] },
  { content: "Pricing page redesign is much clearer now, thank you.", channel: "Sales call note", sentiment: "POS", sentimentScore: 0.65, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Two-factor authentication setup was confusing at first.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.35, featureArea: "Authentication", themes: ["Authentication"] },
  { content: "Import wizard now shows a clear progress bar, nice touch.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Import", themes: ["Import"] },
  { content: "Client is happy overall but wants a mobile app roadmap.", channel: "Sales call note", sentiment: "NEU", sentimentScore: 0.1, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Fast, reliable, and the support team is top notch.", channel: "App store review", sentiment: "POS", sentimentScore: 0.9, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Dashboard export doesn't include the applied filters.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Onboarding for new team members has become effortless.", channel: "NPS survey", sentiment: "POS", sentimentScore: 0.8, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Bulk actions menu is hidden behind an unclear icon.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Bulk Actions", themes: ["Bulk Actions"] },
  { content: "Great value for the price compared to competitors.", channel: "Community post", sentiment: "POS", sentimentScore: 0.75, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Notification bell badge count is often inaccurate.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.3, featureArea: "Notifications", themes: ["Notifications"] },
  { content: "Product works as advertised, no surprises so far.", channel: "NPS survey", sentiment: "NEU", sentimentScore: 0.0, featureArea: "General", themes: ["General"] },
  { content: "SSO rollout across our org went smoothly this time.", channel: "Sales call note", sentiment: "POS", sentimentScore: 0.75, featureArea: "SSO Requests", themes: ["SSO Requests"] },
  { content: "Export feature timed out on a 10,000 row report.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.6, featureArea: "Export Feature", themes: ["Export Feature"] },
  { content: "The theme detection AI keeps improving each release.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Theme Detection", themes: ["Theme Detection"] },
  { content: "Billing support was patient explaining our invoice.", channel: "Support ticket", sentiment: "POS", sentimentScore: 0.6, featureArea: "Billing", themes: ["Billing"] },
  { content: "Mobile experience is finally on par with desktop.", channel: "App store review", sentiment: "POS", sentimentScore: 0.8, featureArea: "Mobile Experience", themes: ["Mobile Experience"] },
  { content: "Search index seems stale, new items take hours to appear.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Search Quality", themes: ["Search Quality"] },
  { content: "Decent tool but documentation could use more examples.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.1, featureArea: "Developer Experience", themes: ["Developer Experience"] },
  { content: "Dashboard finally loads instantly even with lots of data.", channel: "Community post", sentiment: "POS", sentimentScore: 0.85, featureArea: "Dashboard UX", themes: ["Dashboard UX"] },
  { content: "Onboarding survey questions felt repetitive.", channel: "NPS survey", sentiment: "NEU", sentimentScore: -0.05, featureArea: "Onboarding", themes: ["Onboarding"] },
  { content: "Support macros speed up our common replies a lot.", channel: "Community post", sentiment: "POS", sentimentScore: 0.7, featureArea: "Support Quality", themes: ["Support Quality"] },
  { content: "Pricing calculator on the website gives wrong totals.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.5, featureArea: "Pricing", themes: ["Pricing Concerns"] },
  { content: "Really solid API, integrated with our stack in a day.", channel: "Community post", sentiment: "POS", sentimentScore: 0.85, featureArea: "Developer Experience", themes: ["Developer Experience"] },
  { content: "Authentication tokens expire without any warning banner.", channel: "Support ticket", sentiment: "NEG", sentimentScore: -0.4, featureArea: "Authentication", themes: ["Authentication"] },
  { content: "Bulk import now validates rows before committing, great fix.", channel: "Support ticket", sentiment: "POS", sentimentScore: 0.75, featureArea: "Import", themes: ["Import"] },
  { content: "Overall a strong product, minor polish still needed.", channel: "App store review", sentiment: "NEU", sentimentScore: 0.15, featureArea: "General", themes: ["General"] }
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
    if (i % 20 === 0) console.log(`  ...${i}/${FEEDBACK_ITEMS.length}`);
    const daysAgo = Math.floor(Math.random() * 30);
    const createdAt = new Date(Date.now() - daysAgo * 86400000);

    const feedback = await withRetry(() => prisma.feedback.create({
      data: {
        content: item.content,
        channel: item.channel,
        workspaceId: workspace.id,
        createdAt,
        sentiment: item.sentiment,
        sentimentScore: item.sentimentScore,
        featureArea: item.featureArea
      }
    }));

    await withRetry(() => prisma.embedding.create({
      data: { feedbackId: feedback.id, vector: JSON.stringify(toVector(item.content)) }
    }));

    for (const themeName of item.themes) {
      const theme = await withRetry(() => prisma.theme.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: themeName } },
        update: {},
        create: { name: themeName, workspaceId: workspace.id }
      }));
      await withRetry(() => prisma.feedbackTheme.upsert({
        where: { feedbackId_themeId: { feedbackId: feedback.id, themeId: theme.id } },
        update: {},
        create: { feedbackId: feedback.id, themeId: theme.id, confidence: 1.0 }
      }));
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