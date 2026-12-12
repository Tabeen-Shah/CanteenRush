// Validation rules of the app (the server checks the same rules again)
export const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]{2,}$/;
export const CONTACT_REGEX = /^03\d{9}$/;
export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const NAME_HINT = "Enter your full name (letters only).";
export const CONTACT_HINT = "Enter an 11-digit number starting with 0.";
export const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";