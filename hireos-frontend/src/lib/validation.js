// src/lib/validation.js
//
// Small, dependency-free validation helpers shared by every form in the app.
// Each `validateX` function returns an error string, or "" when the value is valid,
// so it can be dropped straight into a field's error state:
//
//   const err = validateEmail(email);
//   setErrors((e) => ({ ...e, email: err }));

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Accepts things like +91 98765 43210, (415) 555-2671, 415-555-2671, 9876543210
export const PHONE_RE = /^[+]?[\d\s().-]{7,20}$/;
export const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

export function validateRequired(value, label = "This field") {
    if (value === undefined || value === null) return `${label} is required`;
    if (typeof value === "string" && !value.trim()) return `${label} is required`;
    return "";
}

export function validateName(value, label = "Name", min = 2) {
    const required = validateRequired(value, label);
    if (required) return required;
    if (value.trim().length < min) return `${label} must be at least ${min} characters`;
    return "";
}

export function validateEmail(value, label = "Email") {
    const required = validateRequired(value, label);
    if (required) return required;
    if (!EMAIL_RE.test(value.trim())) return "Please enter a valid email address";
    return "";
}

export function validatePhone(value, label = "Phone number") {
    // Phone is usually optional — only validate the format if something was entered.
    if (!value || !value.trim()) return "";
    if (!PHONE_RE.test(value.trim())) return `Please enter a valid ${label.toLowerCase()} (digits only, 7-15 digits)`;
    return "";
}

export function validateUrl(value, label = "URL") {
    if (!value || !value.trim()) return "";
    if (!URL_RE.test(value.trim())) return `Please enter a valid ${label.toLowerCase()} starting with http:// or https://`;
    return "";
}

export function validatePassword(value, { min = 8, label = "Password" } = {}) {
    const required = validateRequired(value, label);
    if (required) return required;
    if (value.length < min) return `${label} must be at least ${min} characters`;
    if (!/[a-zA-Z]/.test(value) || !/[0-9]/.test(value)) {
        return `${label} must contain both letters and numbers`;
    }
    return "";
}

export function validateConfirmPassword(value, original, label = "Passwords") {
    const required = validateRequired(value, "Confirm password");
    if (required) return required;
    if (value !== original) return `${label} don't match`;
    return "";
}

export function validateMinLength(value, min, label = "This field") {
    const required = validateRequired(value, label);
    if (required) return required;
    if (value.trim().length < min) return `${label} must be at least ${min} characters`;
    return "";
}

export function validateFutureDate(dateStr, label = "Date") {
    const required = validateRequired(dateStr, label);
    if (required) return required;
    // Compare using local dates (yyyy-mm-dd) at midnight so "today" is always valid.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const picked = new Date(`${dateStr}T00:00:00`);
    if (picked < today) return `${label} cannot be in the past`;
    return "";
}

export function validateFile(file, { accept = [], maxSizeMB = 10, label = "File" } = {}) {
    if (!file) return "";
    if (accept.length > 0) {
        const okType = accept.some((type) =>
            type.startsWith(".")
                ? file.name.toLowerCase().endsWith(type.toLowerCase())
                : file.type === type
        );
        if (!okType) return `${label} must be one of: ${accept.join(", ")}`;
    }
    const maxBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxBytes) return `${label} must be smaller than ${maxSizeMB} MB`;
    if (file.size === 0) return `${label} appears to be empty`;
    return "";
}

/**
 * Runs a map of { field: validatorFn } against a form object and returns
 * { errors, isValid }. Each validatorFn receives the form's current value(s)
 * for that field and must return an error string ("" when valid).
 *
 * Example:
 *   const { errors, isValid } = runValidators({
 *     name: () => validateName(form.name),
 *     email: () => validateEmail(form.email),
 *   });
 */
export function runValidators(validatorMap) {
    const errors = {};
    let isValid = true;
    for (const [field, fn] of Object.entries(validatorMap)) {
        const err = fn();
        if (err) {
            errors[field] = err;
            isValid = false;
        }
    }
    return { errors, isValid };
}
