import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

export default function MarketingFooter() {
    return (
        <footer className="border-t border-border bg-background" data-testid="marketing-footer">
            <div className="mx-auto max-w-7xl px-6 md:px-12 py-16 flex flex-col md:flex-row md:items-start md:justify-between gap-10">
                <div>
                    <Link to="/" className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground grid place-items-center">
                            <Sparkles className="h-4 w-4" />
                        </div>
                        <span className="font-display font-bold text-lg">
                            HireOS<span className="text-accent">.</span>
                        </span>
                    </Link>
                    <p className="mt-4 text-sm text-muted-foreground max-w-xs">
                        The AI-native hiring platform built for modern talent teams.
                    </p>
                </div>

                <div className="flex gap-10">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-[0.2em] text-foreground mb-4">
                            Product
                        </div>
                        <ul className="space-y-2 text-sm">
                            <li>
                                <Link to="/pricing" className="text-muted-foreground hover:text-foreground transition-colors">
                                    Pricing
                                </Link>
                            </li>
                            <li>
                                <Link to="/login" className="text-muted-foreground hover:text-foreground transition-colors">
                                    Sign in
                                </Link>
                            </li>
                            <li>
                                <Link to="/signup" className="text-muted-foreground hover:text-foreground transition-colors">
                                    Get started
                                </Link>
                            </li>
                        </ul>
                    </div>

                    <div>
                        <div className="text-xs font-bold uppercase tracking-[0.2em] text-foreground mb-4">
                            Legal
                        </div>
                        <ul className="space-y-2 text-sm">
                            <li>
                                <Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">
                                    Privacy Policy
                                </Link>
                            </li>
                            <li>
                                <Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">
                                    Terms of Service
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>

            <div className="border-t border-border">
                <div className="mx-auto max-w-7xl px-6 md:px-12 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>© 2026 HireOS, Inc. All rights reserved.</span>
                </div>
            </div>
        </footer>
    );
}
