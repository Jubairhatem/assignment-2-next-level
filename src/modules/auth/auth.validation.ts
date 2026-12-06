import { ValidationErrorItem } from '../../utils/AppError';
import {
  EMAIL_REGEX,
  asRecord,
  isNonEmptyString,
  throwIfErrors,
} from '../../utils/validation';
import { Role } from '../../types/roles';

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface LoginInput {
  email: string;
  password: string;
}

export function validateSignupBody(body: unknown): SignupInput {
  const data = asRecord(body);
  const errors: ValidationErrorItem[] = [];

  if (!isNonEmptyString(data.name)) {
    errors.push({ field: 'name', message: 'Name is required' });
  }

  if (!isNonEmptyString(data.email)) {
    errors.push({ field: 'email', message: 'Email is required' });
  } else if (!EMAIL_REGEX.test(data.email.trim())) {
    errors.push({ field: 'email', message: 'Email must be a valid email address' });
  }

  if (!isNonEmptyString(data.password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  } else if (data.password.length < 6) {
    errors.push({
      field: 'password',
      message: 'Password must be at least 6 characters',
    });
  }

  let role: Role = 'attendee';
  if (data.role !== undefined && data.role !== null) {
    if (data.role === 'attendee' || data.role === 'organizer') {
      role = data.role;
    } else {
      errors.push({
        field: 'role',
        message: "Role must be either 'attendee' or 'organizer'",
      });
    }
  }

  throwIfErrors(errors);

  return {
    name: (data.name as string).trim(),
    email: (data.email as string).trim(),
    password: data.password as string,
    role,
  };
}

export function validateLoginBody(body: unknown): LoginInput {
  const data = asRecord(body);
  const errors: ValidationErrorItem[] = [];

  if (!isNonEmptyString(data.email)) {
    errors.push({ field: 'email', message: 'Email is required' });
  } else if (!EMAIL_REGEX.test(data.email.trim())) {
    errors.push({ field: 'email', message: 'Email must be a valid email address' });
  }

  if (!isNonEmptyString(data.password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  throwIfErrors(errors);

  return {
    email: (data.email as string).trim(),
    password: data.password as string,
  };
}
