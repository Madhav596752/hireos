// src/pages/ResetPassword.jsx
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sparkles, ArrowRight, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/api/auth";
import { validatePassword, validateConfirmPassword, runValidators } from "@/lib/validation";
import { cn } from "@/lib/utils";

export default function ResetPassword() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") || "";

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});

    const validate = () =>
        runValidators({
            password: () => validatePassword(password, { label: "New password" }),
            confirm: () => validateConfirmPassword(confirm, password),
        });

    const blur = (field) => () => {
        setTouched((t) => ({ ...t, [field]: true }));
        const { errors: fieldErrors } = validate();
        setErrors(fieldErrors);
    };

    const submit = async (e) => {
        e.preventDefault();
        setTouched({ password: true, confirm: true });
        const { errors: fieldErrors, isValid } = validate();
        setErrors(fieldErrors);
        if (!isValid) return;
        setLoading(true);
        try {
            await authApi.resetPassword(token, password);
            setDone(true);
            toast.success("Password reset — you can now sign in.");
            setTimeout(() => navigate("/login"), 2000);
        } catch (err) {
            toast.error(err.message || "Could not reset password. The link may have expired.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col" data-testid="reset-password-page">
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
                    {!token ? (
                        <div className="text-center">
                            <AlertTriangle className="h-10 w-10 text-destructive mx-auto mb-4" />
                            <h1 className="text-2xl font-display font-bold tracking-tight">Invalid reset link</h1>
                            <p className="text-sm text-muted-foreground mt-2">
                                This link is missing its reset token. Please request a new one.
                            </p>
                            <Link to="/forgot-password" className="text-sm text-foreground underline mt-6 inline-block">
                                Request a new link
                            </Link>
                        </div>
                    ) : done ? (
                        <div className="text-center">
                            <CheckCircle2 className="h-10 w-10 text-success mx-auto mb-4" />
                            <h1 className="text-2xl font-display font-bold tracking-tight">Password reset!</h1>
                            <p className="text-sm text-muted-foreground mt-2">Taking you to sign in…</p>
                        </div>
                    ) : (
                        <form onSubmit={submit} data-testid="reset-password-form">
                            <h1 className="text-3xl font-display font-bold tracking-tight">Set a new password</h1>
                            <p className="text-sm text-muted-foreground mt-2">
                                Choose a new password for your account.
                            </p>
                            <div className="space-y-4 mt-8">
                                <div>
                                    <Label htmlFor="password">New password</Label>
                                    <Input
                                        id="password"
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onBlur={blur("password")}
                                        placeholder="At least 8 characters, letters + numbers"
                                        className={cn("mt-1.5", touched.password && errors.password && "border-destructive focus-visible:ring-destructive")}
                                        data-testid="reset-password-input"
                                        aria-invalid={touched.password && !!errors.password}
                                        required
                                        minLength={8}
                                    />
                                    {touched.password && <FieldError message={errors.password} testId="reset-password-error" />}
                                </div>
                                <div>
                                    <Label htmlFor="confirm">Confirm password</Label>
                                    <Input
                                        id="confirm"
                                        type="password"
                                        value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)}
                                        onBlur={blur("confirm")}
                                        className={cn("mt-1.5", touched.confirm && errors.confirm && "border-destructive focus-visible:ring-destructive")}
                                        data-testid="reset-password-confirm-input"
                                        aria-invalid={touched.confirm && !!errors.confirm}
                                        required
                                        minLength={8}
                                    />
                                    {touched.confirm && <FieldError message={errors.confirm} testId="reset-password-confirm-error" />}
                                </div>
                                <Button type="submit" className="w-full" disabled={loading} data-testid="reset-password-submit-btn">
                                    {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Resetting…</> : <>Reset password <ArrowRight className="h-4 w-4 ml-1" /></>}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
