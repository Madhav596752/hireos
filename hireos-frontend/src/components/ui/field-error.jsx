import { AlertCircle } from "lucide-react";

/**
 * Small inline validation message shown under a form field.
 * Renders nothing when there's no message, so it's safe to always mount.
 */
export function FieldError({ message, testId }) {
    if (!message) return null;
    return (
        <p
            className="flex items-center gap-1 text-xs text-destructive mt-1.5"
            role="alert"
            data-testid={testId}
        >
            <AlertCircle className="h-3 w-3 shrink-0" />
            {message}
        </p>
    );
}
