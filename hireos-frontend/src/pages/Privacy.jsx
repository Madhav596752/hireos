import { Badge } from "@/components/ui/badge";

const SECTIONS = [
    {
        title: "1. Information we collect",
        body: `When you create a HireOS workspace, we collect your name, work email, and company name. As you use the product, we also store the candidate and job data you add — including resumes, contact details, and screening results you upload or generate through the platform.`,
    },
    {
        title: "2. How we use your information",
        body: `We use account data to operate your workspace, authenticate sign-ins, and send transactional emails (such as interview invitations you send to candidates). We do not sell your data or your candidates' data to third parties.`,
    },
    {
        title: "3. Data isolation",
        body: `HireOS is multi-tenant: your jobs, candidates, and messages are scoped to your company and are not visible to other companies using the platform.`,
    },
    {
        title: "4. Data retention",
        body: `We retain your workspace data for as long as your account is active. You can request deletion of your account and associated data at any time by contacting us.`,
    },
    {
        title: "5. Third-party processors",
        body: `We use third-party services to operate HireOS, including hosting (Render, Netlify), database (Neon/PostgreSQL), file storage (Cloudinary), transactional email (Brevo), and AI providers (Groq, Gemini) for resume screening. These providers process data only as needed to deliver the service.`,
    },
    {
        title: "6. Your rights",
        body: `You may access, correct, or request deletion of your personal data at any time from your account settings, or by contacting us directly.`,
    },
    {
        title: "7. Contact",
        body: `If you have questions about this policy, please reach out to your workspace administrator or the HireOS team.`,
    },
];

export default function Privacy() {
    return (
        <div data-testid="privacy-page">
            <section className="py-20 md:py-28">
                <div className="mx-auto max-w-3xl px-6 md:px-12">
                    <Badge variant="outline" className="font-mono text-xs mb-4">LEGAL</Badge>
                    <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tight">Privacy Policy</h1>
                    <p className="text-sm text-muted-foreground mt-2">Last updated: July 2026</p>

                    <div className="mt-10 space-y-8">
                        {SECTIONS.map((s) => (
                            <div key={s.title}>
                                <h2 className="font-display text-lg font-semibold mb-2">{s.title}</h2>
                                <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}
