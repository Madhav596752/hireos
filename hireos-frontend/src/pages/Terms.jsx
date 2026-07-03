import { Badge } from "@/components/ui/badge";

const SECTIONS = [
    {
        title: "1. Acceptance of terms",
        body: `By creating a HireOS workspace or using the platform, you agree to these Terms of Service. If you're using HireOS on behalf of a company, you're agreeing on that company's behalf.`,
    },
    {
        title: "2. Your account",
        body: `You're responsible for keeping your login credentials secure and for all activity that happens under your account. Please let us know immediately if you suspect unauthorized access.`,
    },
    {
        title: "3. Acceptable use",
        body: `You agree not to use HireOS to store or process data you don't have the right to hold (such as candidate data collected without consent), to attempt to access other companies' workspaces, or to disrupt the service.`,
    },
    {
        title: "4. Candidate data responsibility",
        body: `You are responsible for ensuring you have a lawful basis to collect, store, and process the candidate data you add to HireOS, including compliance with applicable employment and data-protection laws in your jurisdiction.`,
    },
    {
        title: "5. Service availability",
        body: `We aim to keep HireOS available and reliable, but the service is provided "as is" without guarantee of uninterrupted availability. We may update or change features over time.`,
    },
    {
        title: "6. Termination",
        body: `You may stop using HireOS and close your workspace at any time. We may suspend or terminate accounts that violate these terms.`,
    },
    {
        title: "7. Contact",
        body: `Questions about these terms can be directed to your workspace administrator or the HireOS team.`,
    },
];

export default function Terms() {
    return (
        <div data-testid="terms-page">
            <section className="py-20 md:py-28">
                <div className="mx-auto max-w-3xl px-6 md:px-12">
                    <Badge variant="outline" className="font-mono text-xs mb-4">LEGAL</Badge>
                    <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tight">Terms of Service</h1>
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
