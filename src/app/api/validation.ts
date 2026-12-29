/**
 * Human-friendly validation and error messages for the mobile app.
 *
 * Client-side rules mirror the backend DTOs:
 *   authservice/request/SignupRequest.java  (username, password, email, phone_number)
 *   authservice/request/AuthRequestDTO.java (username, password)
 *
 * Showing these before the network call means the user sees a clear explanation
 * ("Password must be at least 6 characters") instead of a raw 400 JSON dump.
 */

export type SignupFields = {
  username: string;
  password: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
};

export type LoginFields = {
  username: string;
  password: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIGITS_ONLY = /^\d+$/;

/** Returns the first friendly validation message, or null when everything is valid. */
export function validateSignup(fields: SignupFields): string | null {
  const username = (fields.username ?? '').trim();
  const password = fields.password ?? '';
  const email = (fields.email ?? '').trim();
  const firstName = fields.firstName ?? '';
  const lastName = fields.lastName ?? '';
  const phoneNumber = (fields.phoneNumber ?? '').trim();

  if (!username) {
    return 'User Name is required. Please enter a username.';
  }
  if (username.length > 100) {
    return 'User Name is too long — please use 100 characters or fewer.';
  }
  if (!password) {
    return 'Password is required. Please enter a password.';
  }
  if (password.length < 6) {
    return `Password is too short — it must be at least 6 characters (you entered ${password.length}).`;
  }
  if (password.length > 100) {
    return 'Password is too long — please use 100 characters or fewer.';
  }
  if (email && !EMAIL_PATTERN.test(email)) {
    return 'Email is not valid — use a format like name@example.com, or leave it blank.';
  }
  if (email.length > 255) {
    return 'Email is too long — please use 255 characters or fewer.';
  }
  if (firstName.length > 100) {
    return 'First Name is too long — please use 100 characters or fewer.';
  }
  if (lastName.length > 100) {
    return 'Last Name is too long — please use 100 characters or fewer.';
  }
  if (phoneNumber && !DIGITS_ONLY.test(phoneNumber)) {
    return 'Phone Number must contain digits only, or leave it blank.';
  }

  return null;
}

/** Returns the first friendly validation message, or null when everything is valid. */
export function validateLogin(fields: LoginFields): string | null {
  const username = (fields.username ?? '').trim();
  const password = fields.password ?? '';

  if (!username) {
    return 'User Name is required. Please enter your username.';
  }
  if (!password) {
    return 'Password is required. Please enter your password.';
  }
  if (password.length < 6) {
    return `Password must be at least 6 characters (you entered ${password.length}).`;
  }

  return null;
}

/** Turns Spring Boot ProblemDetail JSON into a message a normal user understands. */
export function friendlyApiMessage(
  status: number,
  data: any,
  fallback = 'Something went wrong. Please try again.',
): string {
  let detail = '';
  if (typeof data?.detail === 'string') {
    detail = data.detail;
  } else if (Array.isArray(data?.detail)) {
    detail = data.detail.map((d: any) => d?.msg ?? d?.defaultMessage ?? '').join('; ');
  }
  const text = detail.toLowerCase();

  if (text.includes('password') && text.includes('size')) {
    return 'Password must be between 6 and 100 characters.';
  }
  if (text.includes('password') && text.includes('blank')) {
    return 'Password is required. Please enter a password.';
  }
  if (text.includes('username') && text.includes('blank')) {
    return 'User Name is required. Please enter a username.';
  }
  if (text.includes('username') && text.includes('size')) {
    return 'User Name must be 100 characters or fewer.';
  }
  if (text.includes('email')) {
    return 'Email is not valid — use a format like name@example.com, or leave it blank.';
  }
  if (text.includes('phone_number') || text.includes('phonenumber')) {
    return 'Phone Number must be a positive whole number, or leave it blank.';
  }
  if (status === 401) {
    return 'Incorrect User Name or Password. Please try again.';
  }
  if (status === 403) {
    return 'You are not allowed to perform this action.';
  }
  if (status === 409 || text.includes('already exists') || text.includes('duplicate') || text.includes('unique')) {
    return 'That User Name is already taken. Please choose a different one.';
  }
  if (status === 404) {
    return 'The requested information was not found.';
  }
  if (status >= 500) {
    return 'The server ran into a problem. Check the containers with verify-all.ps1.';
  }
  if (status === 400 && detail) {
    return `Please check your details: ${detail}`;
  }
  return fallback;
}

/** Friendly message when the phone cannot reach the Docker services at all. */
export function networkErrorMessage(): string {
  return 'Cannot reach the server. Make sure Docker containers are running and the host in src/app/api/config.ts is correct.';
}
