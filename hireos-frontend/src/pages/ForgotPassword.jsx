// src/pages/ForgotPassword.jsx
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sparkles, ArrowRight, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/api/auth";
import { validateEmail } from "@/lib/validation";
import { cn } from "@/lib/utils";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState("");
    const [touched, setTouched] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setTouched(true);
        const err = validateEmail(email);
        setError(err);
        if (err) return;
        setLoading(true);
        try {
            await authApi.forgotPassword(email);
            setSent(true);
        } catch (err) {
            toast.error(err.message || "Could not send reset link");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col" data-testid="forgot-password-page">
            <div className="flex items-center justify-between p-6">
                <Link to="/" className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground grid place-items-center">
                        <Sparkles className="h-4 w-4" />
                    </div>
                    <span className="font-display font-bold">HireOS.</span>
                </Link>
                <ThemeToggle />
            </div>

            <div className="flex-1 flex items-center justify-center p-6">
                <div className="w-full max-w-sm">
                    {sent ? (
                        <div className="text-center" data-testid="forgot-password-sent">
                            <div className="h-14 w-14 rounded-full bg-primary/10 grid place-items-center mx-auto mb-4">
                                <MailCheck className="h-6 w-6 text-primary" />
                            </div>
                            <h1 className="text-2xl font-display font-bold tracking-tight">Check your email</h1>
                            <p className="text-sm text-muted-foreground mt-2">
                                If an account exists for <strong>{email}</strong>, we've sent a link to reset your password. The link expires in 15 minutes.
                            </p>
                            <Link to="/login" className="text-sm text-foreground underline mt-6 inline-block">
                                Back to sign in
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={submit} data-testid="forgot-password-form">
                            <h1 className="text-3xl font-display font-bold tracking-tight">Forgot password?</h1>
                            <p className="text-sm text-muted-foreground mt-2">
                                Enter your work email and we'll send you a link to reset your password.
                            </p>
                            <div className="space-y-4 mt-8">
                                <div>
                                    <Label htmlFor="email">Email</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        onBlur={() => { setTouched(true); setError(validateEmail(email)); }}
                                        placeholder="you@company.com"
                                        className={cn("mt-1.5", touched && error && "border-destructive focus-visible:ring-destructive")}
                                        data-testid="forgot-password-email-input"
                                        aria-invalid={touched && !!error}
                                        required
                                    />
                                    {touched && <FieldError message={error} testId="forgot-password-email-error" />}
                                </div>
                                <Button type="submit" className="w-full" disabled={loading} data-testid="forgot-password-submit-btn">
                                    {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Sending…</> : <>Send reset link <ArrowRight className="h-4 w-4 ml-1" /></>}
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground text-center mt-6">
                                Remembered your password?{" "}<Link to="/login" className="text-foreground underline">Sign in</Link>
                            </p>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
