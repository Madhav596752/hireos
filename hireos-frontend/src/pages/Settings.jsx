// src/pages/Settings.jsx — fully API-connected, nothing static
import { useState, useEffect, useRef, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { FieldError } from "@/components/ui/field-error";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    User2, Users2, Loader2, UserPlus, Trash2, MailCheck, Camera, AlertCircle, RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { authApi } from "@/api/auth";
import { teamApi } from "@/api/team";
import {
    validateName, validateEmail, validateRequired, validatePassword,
    validateConfirmPassword, validateFile, runValidators,
} from "@/lib/validation";

const TABS = [
    { id: "profile", label: "Profile", icon: User2 },
    { id: "team", label: "Team", icon: Users2 },
];

export default function Settings() {
    const [tab, setTab] = useState("profile");

    return (
        <div className="space-y-6" data-testid="settings-page">
            <div>
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">Workspace</div>
                <h1 className="text-3xl font-display font-bold tracking-tight mt-1">Settings</h1>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <nav className="lg:col-span-1 space-y-1">
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTab(t.id)}
                            data-testid={`settings-tab-${t.id}`}
                            className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 text-sm rounded-md transition-colors",
                                tab === t.id
                                    ? "bg-secondary text-foreground font-medium"
                                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                            )}
                        >
                            <t.icon className="h-4 w-4" />
                            {t.label}
                        </button>
                    ))}
                </nav>

                <div className="lg:col-span-3 space-y-6">
                    {tab === "profile" && <ProfileTab />}
                    {tab === "team" && <TeamTab />}
                </div>
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────
// Profile
// ─────────────────────────────────────────────────────────────────────────

function ProfileTab() {
    const { user, setUser } = useAuth();
    const [form, setForm] = useState({ name: user?.name || "", company: user?.company || "" });
    const [saving, setSaving] = useState(false);
    const [profileErrors, setProfileErrors] = useState({});
    const [profileTouched, setProfileTouched] = useState({});

    const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
    const [savingPw, setSavingPw] = useState(false);
    const [pwErrors, setPwErrors] = useState({});
    const [pwTouched, setPwTouched] = useState({});

    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [avatarError, setAvatarError] = useState("");
    const fileInputRef = useRef(null);

    const validateProfile = () =>
        runValidators({
            name: () => validateName(form.name, "Full name"),
        });

    const blurProfile = (field) => () => {
        setProfileTouched((t) => ({ ...t, [field]: true }));
        const { errors } = validateProfile();
        setProfileErrors(errors);
    };

    const saveProfile = async (e) => {
        e.preventDefault();
        setProfileTouched({ name: true });
        const { errors, isValid } = validateProfile();
        setProfileErrors(errors);
        if (!isValid) return;
        setSaving(true);
        try {
            const updated = await authApi.updateProfile(form);
            setUser(updated);
            localStorage.setItem("hireos_user", JSON.stringify(updated));
            toast.success("Profile saved");
        } catch (err) {
            toast.error(err.message || "Could not save profile");
        } finally {
            setSaving(false);
        }
    };

    const handleAvatarPick = () => fileInputRef.current?.click();

    const handleAvatarChange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        const err = validateFile(file, {
            accept: ["image/jpeg", "image/png", "image/webp", ".jpg", ".jpeg", ".png", ".webp"],
            maxSizeMB: 5,
            label: "Avatar",
        });
        if (err) {
            setAvatarError(err);
            toast.error(err);
            return;
        }
        setAvatarError("");
        setUploadingAvatar(true);
        try {
            const updated = await authApi.uploadAvatar(file);
            setUser(updated);
            localStorage.setItem("hireos_user", JSON.stringify(updated));
            toast.success("Avatar updated");
        } catch (err) {
            toast.error(err.message || "Could not upload avatar");
        } finally {
            setUploadingAvatar(false);
        }
    };

    const validatePw = () =>
        runValidators({
            currentPassword: () => validateRequired(pwForm.currentPassword, "Current password"),
            newPassword: () => validatePassword(pwForm.newPassword, { label: "New password" }),
            confirm: () => validateConfirmPassword(pwForm.confirm, pwForm.newPassword),
        });

    const blurPw = (field) => () => {
        setPwTouched((t) => ({ ...t, [field]: true }));
        const { errors } = validatePw();
        setPwErrors(errors);
    };

    const savePassword = async (e) => {
        e.preventDefault();
        setPwTouched({ currentPassword: true, newPassword: true, confirm: true });
        const { errors, isValid } = validatePw();
        setPwErrors(errors);
        if (!isValid) return;
        if (pwForm.currentPassword === pwForm.newPassword) {
            setPwErrors((e) => ({ ...e, newPassword: "New password must be different from the current password" }));
            return;
        }
        setSavingPw(true);
        try {
            await authApi.changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
            toast.success("Password updated");
            setPwForm({ currentPassword: "", newPassword: "", confirm: "" });
            setPwTouched({});
        } catch (err) {
            toast.error(err.message || "Could not update password");
        } finally {
            setSavingPw(false);
        }
    };

    return (
        <div className="space-y-6">
            <Card className="border border-border p-6">
                <h2 className="font-display text-lg font-semibold">Profile</h2>
                <p className="text-sm text-muted-foreground mt-1">Update your personal information.</p>
                <Separator className="my-6" />
                <div className="flex items-center gap-4 mb-6">
                    <div className="relative">
                        <Avatar className="h-16 w-16">
                            <AvatarImage src={user?.avatarUrl} />
                            <AvatarFallback className="text-xl">{user?.name?.[0]}</AvatarFallback>
                        </Avatar>
                        {uploadingAvatar && (
                            <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70">
                                <Loader2 className="h-5 w-5 animate-spin" />
                            </div>
                        )}
                    </div>
                    <div>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={handleAvatarChange}
                            data-testid="avatar-file-input"
                        />
                        <Button variant="outline" size="sm" type="button" onClick={handleAvatarPick} disabled={uploadingAvatar}>
                            <Camera className="h-3.5 w-3.5 mr-1.5" />
                            {uploadingAvatar ? "Uploading…" : "Change avatar"}
                        </Button>
                        {avatarError && <FieldError message={avatarError} />}
                    </div>
                </div>
                <form onSubmit={saveProfile}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <Label>Full name</Label>
                            <Input
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                onBlur={blurProfile("name")}
                                className={cn("mt-1.5", profileTouched.name && profileErrors.name && "border-destructive focus-visible:ring-destructive")}
                                aria-invalid={profileTouched.name && !!profileErrors.name}
                            />
                            {profileTouched.name && <FieldError message={profileErrors.name} />}
                        </div>
                        <div>
                            <Label>Email</Label>
                            <Input value={user?.email || ""} disabled className="mt-1.5 opacity-60" />
                        </div>
                        <div>
                            <Label>Role</Label>
                            <Input value={user?.role || ""} disabled className="mt-1.5 opacity-60 capitalize" />
                        </div>
                        <div>
                            <Label>Company</Label>
                            <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="mt-1.5" />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 mt-6">
                        <Button variant="outline" type="button" onClick={() => { setForm({ name: user?.name || "", company: user?.company || "" }); setProfileErrors({}); setProfileTouched({}); }}>Cancel</Button>
                        <Button type="submit" disabled={saving}>
                            {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save changes"}
                        </Button>
                    </div>
                </form>
            </Card>

            <Card className="border border-border p-6">
                <h2 className="font-display text-lg font-semibold">Change password</h2>
                <Separator className="my-6" />
                <form onSubmit={savePassword}>
                    <div className="space-y-4 max-w-sm">
                        <div>
                            <Label>Current password</Label>
                            <Input
                                type="password"
                                value={pwForm.currentPassword}
                                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                                onBlur={blurPw("currentPassword")}
                                className={cn("mt-1.5", pwTouched.currentPassword && pwErrors.currentPassword && "border-destructive focus-visible:ring-destructive")}
                                aria-invalid={pwTouched.currentPassword && !!pwErrors.currentPassword}
                                required
                            />
                            {pwTouched.currentPassword && <FieldError message={pwErrors.currentPassword} />}
                        </div>
                        <div>
                            <Label>New password</Label>
                            <Input
                                type="password"
                                value={pwForm.newPassword}
                                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                                onBlur={blurPw("newPassword")}
                                className={cn("mt-1.5", pwTouched.newPassword && pwErrors.newPassword && "border-destructive focus-visible:ring-destructive")}
                                aria-invalid={pwTouched.newPassword && !!pwErrors.newPassword}
                                required
                                minLength={8}
                            />
                            {pwTouched.newPassword && <FieldError message={pwErrors.newPassword} />}
                        </div>
                        <div>
                            <Label>Confirm new password</Label>
                            <Input
                                type="password"
                                value={pwForm.confirm}
                                onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                                onBlur={blurPw("confirm")}
                                className={cn("mt-1.5", pwTouched.confirm && pwErrors.confirm && "border-destructive focus-visible:ring-destructive")}
                                aria-invalid={pwTouched.confirm && !!pwErrors.confirm}
                                required
                            />
                            {pwTouched.confirm && <FieldError message={pwErrors.confirm} />}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 mt-6">
                        <Button type="submit" disabled={savingPw}>
                            {savingPw ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Updating…</> : "Update password"}
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────
// Team
// ─────────────────────────────────────────────────────────────────────────

const ROLE_OPTIONS = ["ADMIN", "HR", "RECRUITER"];

function TeamTab() {
    const { user } = useAuth();
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [inviteOpen, setInviteOpen] = useState(false);
    const [removeTarget, setRemoveTarget] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [roleUpdating, setRoleUpdating] = useState(null);
    const [resendingId, setResendingId] = useState(null);

    const canManage = user?.role === "ADMIN" || user?.role === "HR";

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const data = await teamApi.list();
            setMembers(data);
        } catch (err) {
            setLoadError(err.message || "Could not load team members");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const handleInvited = (member) => {
        setMembers((m) => [...m, member]);
        setInviteOpen(false);
    };

    const handleRoleChange = async (member, role) => {
        if (role === member.role) return;
        setRoleUpdating(member.id);
        const prev = members;
        setMembers((m) => m.map((x) => (x.id === member.id ? { ...x, role } : x)));
        try {
            await teamApi.updateRole(member.id, role);
            toast.success(`${member.name}'s role updated to ${role}`);
        } catch (err) {
            setMembers(prev);
            toast.error(err.message || "Could not update role");
        } finally {
            setRoleUpdating(null);
        }
    };

    const handleResendInvite = async (member) => {
        setResendingId(member.id);
        try {
            const result = await teamApi.resendInvite(member.id);
            if (result.emailSent === false) {
                const clipboardText = result.tempPassword
                    ? `Sign in at ${window.location.origin}/login\nEmail: ${result.email}\nTemp password: ${result.tempPassword}`
                    : result.setPasswordUrl;
                if (clipboardText && navigator.clipboard) {
                    navigator.clipboard.writeText(clipboardText).catch(() => {});
                }
                toast.error(`Couldn't email ${member.name} — new credentials copied to clipboard instead`, {
                    description: result.tempPassword ? `Temp password: ${result.tempPassword}` : undefined,
                    duration: 15000,
                });
            } else {
                toast.success(`Invite re-sent to ${member.name}`);
            }
        } catch (err) {
            toast.error(err.message || "Could not resend invite");
        } finally {
            setResendingId(null);
        }
    };

    const confirmRemove = async () => {
        if (!removeTarget) return;
        setRemoving(true);
        try {
            await teamApi.remove(removeTarget.id);
            setMembers((m) => m.filter((x) => x.id !== removeTarget.id));
            toast.success(`${removeTarget.name} removed from the team`);
            setRemoveTarget(null);
        } catch (err) {
            toast.error(err.message || "Could not remove team member");
        } finally {
            setRemoving(false);
        }
    };

    return (
        <>
            <Card className="border border-border overflow-hidden">
                <div className="p-6 border-b border-border flex items-center justify-between">
                    <div>
                        <h2 className="font-display text-lg font-semibold">Team members</h2>
                        <p className="text-sm text-muted-foreground mt-1">Manage who has access to your workspace.</p>
                    </div>
                    {canManage && (
                        <Button onClick={() => setInviteOpen(true)} data-testid="invite-member-btn">
                            <UserPlus className="h-4 w-4 mr-2" />
                            Invite member
                        </Button>
                    )}
                </div>

                {loading ? (
                    <div className="p-10 flex items-center justify-center text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading team…
                    </div>
                ) : loadError ? (
                    <div className="p-10 flex flex-col items-center gap-3 text-center">
                        <AlertCircle className="h-5 w-5 text-destructive" />
                        <p className="text-sm text-muted-foreground">{loadError}</p>
                        <Button variant="outline" size="sm" onClick={load}>Retry</Button>
                    </div>
                ) : members.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-foreground">No team members yet.</div>
                ) : (
                    <div className="divide-y divide-border">
                        {members.map((m) => {
                            const isSelf = m.id === user?.id;
                            return (
                                <div key={m.id} className="p-4 flex items-center justify-between gap-4" data-testid={`team-member-${m.id}`}>
                                    <div className="flex items-center gap-3 min-w-0">
                                        <Avatar className="h-9 w-9 shrink-0">
                                            <AvatarImage src={m.avatarUrl} />
                                            <AvatarFallback>{m.name?.[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <div className="font-medium text-sm truncate flex items-center gap-2">
                                                {m.name} {isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
                                            </div>
                                            <div className="text-xs text-muted-foreground truncate">{m.email}</div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        {m.status === "invited" && (
                                            <Badge variant="outline" className="gap-1">
                                                <MailCheck className="h-3 w-3" /> Invited
                                            </Badge>
                                        )}
                                        {canManage && !isSelf && m.status === "invited" && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                onClick={() => handleResendInvite(m)}
                                                disabled={resendingId === m.id}
                                                title="Resend invite"
                                                data-testid={`resend-invite-${m.id}`}
                                            >
                                                {resendingId === m.id
                                                    ? <Loader2 className="h-4 w-4 animate-spin" />
                                                    : <RefreshCw className="h-4 w-4" />}
                                            </Button>
                                        )}
                                        {canManage && !isSelf ? (
                                            <Select
                                                value={m.role}
                                                onValueChange={(role) => handleRoleChange(m, role)}
                                                disabled={roleUpdating === m.id}
                                            >
                                                <SelectTrigger className="h-8 w-[110px] text-xs" data-testid={`role-select-${m.id}`}>
                                                    {roleUpdating === m.id ? (
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin mx-auto" />
                                                    ) : (
                                                        <SelectValue />
                                                    )}
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {ROLE_OPTIONS.map((r) => (
                                                        <SelectItem key={r} value={r} className="text-xs capitalize">
                                                            {r.charAt(0) + r.slice(1).toLowerCase()}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Badge variant="secondary" className="capitalize">{m.role?.toLowerCase()}</Badge>
                                        )}
                                        {canManage && !isSelf && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                onClick={() => setRemoveTarget(m)}
                                                data-testid={`remove-member-${m.id}`}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>

            <InviteMemberDialog open={inviteOpen} onOpenChange={setInviteOpen} onInvited={handleInvited} />

            <Dialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Remove team member?</DialogTitle>
                        <DialogDescription>
                            {removeTarget && `${removeTarget.name} will lose access to this workspace immediately. This can't be undone.`}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>Cancel</Button>
                        <Button variant="destructive" onClick={confirmRemove} disabled={removing}>
                            {removing ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Removing…</> : "Remove"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function InviteMemberDialog({ open, onOpenChange, onInvited }) {
    const [form, setForm] = useState({ name: "", email: "", role: "RECRUITER" });
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (open) {
            setForm({ name: "", email: "", role: "RECRUITER" });
            setErrors({});
            setTouched({});
        }
    }, [open]);

    const validate = () =>
        runValidators({
            name: () => validateName(form.name, "Name"),
            email: () => validateEmail(form.email),
        });

    const blur = (field) => () => {
        setTouched((t) => ({ ...t, [field]: true }));
        setErrors(validate().errors);
    };

    const submit = async (e) => {
        e.preventDefault();
        setTouched({ name: true, email: true });
        const { errors, isValid } = validate();
        setErrors(errors);
        if (!isValid) return;
        setSending(true);
        try {
            const member = await teamApi.invite({
                name: form.name.trim(),
                email: form.email.trim().toLowerCase(),
                role: form.role,
            });
            if (member.emailSent === false) {
                // Email didn't go out (common on a Brevo free/trial plan —
                // unverified sender, recipient restrictions, or daily limit).
                // The member is still created with a working temp password,
                // so surface both so the admin can share them manually.
                const clipboardText = member.tempPassword
                    ? `Sign in at ${window.location.origin}/login\nEmail: ${member.email}\nTemp password: ${member.tempPassword}`
                    : member.setPasswordUrl;
                if (clipboardText && navigator.clipboard) {
                    navigator.clipboard.writeText(clipboardText).catch(() => {});
                }
                toast.error(`${member.name} was added, but the invite email couldn't be sent`, {
                    description: member.tempPassword
                        ? `Login copied to clipboard — temp password: ${member.tempPassword}`
                        : "Check BREVO_API_KEY / sender verification in your email settings.",
                    duration: 15000,
                });
            } else {
                toast.success(`Invite sent to ${member.email}`);
            }
            onInvited(member);
        } catch (err) {
            toast.error(err.message || "Could not send invite");
        } finally {
            setSending(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Invite team member</DialogTitle>
                    <DialogDescription>They'll get an email with a link to set their password and join your workspace.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <Label>Full name</Label>
                        <Input
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            onBlur={blur("name")}
                            className={cn("mt-1.5", touched.name && errors.name && "border-destructive focus-visible:ring-destructive")}
                            placeholder="Aditi Rao"
                            data-testid="invite-name-input"
                        />
                        {touched.name && <FieldError message={errors.name} />}
                    </div>
                    <div>
                        <Label>Email</Label>
                        <Input
                            type="email"
                            value={form.email}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                            onBlur={blur("email")}
                            className={cn("mt-1.5", touched.email && errors.email && "border-destructive focus-visible:ring-destructive")}
                            placeholder="aditi@company.com"
                            data-testid="invite-email-input"
                        />
                        {touched.email && <FieldError message={errors.email} />}
                    </div>
                    <div>
                        <Label>Role</Label>
                        <Select value={form.role} onValueChange={(role) => setForm({ ...form, role })}>
                            <SelectTrigger className="mt-1.5" data-testid="invite-role-select">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {ROLE_OPTIONS.map((r) => (
                                    <SelectItem key={r} value={r} className="capitalize">
                                        {r.charAt(0) + r.slice(1).toLowerCase()}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <DialogFooter className="pt-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
                        <Button type="submit" disabled={sending} data-testid="invite-submit-btn">
                            {sending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Sending…</> : "Send invite"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
