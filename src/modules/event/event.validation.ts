import { AppError, ValidationErrorItem } from '../../utils/AppError';
import {
  asRecord,
  hasOwn,
  isNonEmptyString,
  isValidDateString,
  parseInteger,
  parseNumber,
  throwIfErrors,
} from '../../utils/validation';

export interface CreateEventInput {
  title: string;
  description: string;
  category: string;
  date: string;
  location: string;
  total_seats: number;
  price: number;
}

export interface UpdateEventInput {
  title?: string;
  description?: string;
  category?: string;
  date?: string;
  location?: string;
  total_seats?: number;
  price?: number;
}

export interface EventSearchInput {
  search?: string;
}

export function validateCreateEventBody(body: unknown): CreateEventInput {
  const data = asRecord(body);
  const errors: ValidationErrorItem[] = [];

  if (!isNonEmptyString(data.title)) {
    errors.push({ field: 'title', message: 'Title is required' });
  }
  if (!isNonEmptyString(data.description)) {
    errors.push({ field: 'description', message: 'Description is required' });
  }
  if (!isNonEmptyString(data.category)) {
    errors.push({ field: 'category', message: 'Category is required' });
  }
  if (!isNonEmptyString(data.location)) {
    errors.push({ field: 'location', message: 'Location is required' });
  }
  if (!isValidDateString(data.date)) {
    errors.push({
      field: 'date',
      message: 'Date is required and must be a valid date',
    });
  }

  const totalSeats = parseInteger(data.total_seats);
  if (totalSeats === null || totalSeats <= 0) {
    errors.push({
      field: 'total_seats',
      message: 'Total seats must be an integer greater than 0',
    });
  }

  const price = parseNumber(data.price);
  if (price === null || price < 0) {
    errors.push({
      field: 'price',
      message: 'Price must be a number greater than or equal to 0',
    });
  }

  throwIfErrors(errors);

  return {
    title: (data.title as string).trim(),
    description: (data.description as string).trim(),
    category: (data.category as string).trim(),
    date: data.date as string,
    location: (data.location as string).trim(),
    total_seats: totalSeats as number,
    price: price as number,
  };
}

export function validateUpdateEventBody(body: unknown): UpdateEventInput {
  const data = asRecord(body);
  const errors: ValidationErrorItem[] = [];
  const updates: UpdateEventInput = {};
  let provided = 0;

  const handleStringField = (
    key: 'title' | 'description' | 'category' | 'location',
    label: string,
  ): void => {
    if (!hasOwn(data, key)) {
      return;
    }
    provided += 1;
    const value = data[key];
    if (!isNonEmptyString(value)) {
      errors.push({ field: key, message: `${label} is required` });
      return;
    }
    updates[key] = value.trim();
  };

  handleStringField('title', 'Title');
  handleStringField('description', 'Description');
  handleStringField('category', 'Category');
  handleStringField('location', 'Location');

  if (hasOwn(data, 'date')) {
    provided += 1;
    if (!isValidDateString(data.date)) {
      errors.push({ field: 'date', message: 'Date must be a valid date' });
    } else {
      updates.date = data.date as string;
    }
  }

  if (hasOwn(data, 'total_seats')) {
    provided += 1;
    const totalSeats = parseInteger(data.total_seats);
    if (totalSeats === null || totalSeats <= 0) {
      errors.push({
        field: 'total_seats',
        message: 'Total seats must be an integer greater than 0',
      });
    } else {
      updates.total_seats = totalSeats;
    }
  }

  if (hasOwn(data, 'price')) {
    provided += 1;
    const price = parseNumber(data.price);
    if (price === null || price < 0) {
      errors.push({
        field: 'price',
        message: 'Price must be a number greater than or equal to 0',
      });
    } else {
      updates.price = price;
    }
  }

  if (provided === 0) {
    throw AppError.badRequest('Validation Error', [
      { field: 'body', message: 'At least one field is required' },
    ]);
  }

  throwIfErrors(errors);

  return updates;
}

export function validateEventSearch(query: unknown): EventSearchInput {
  const data = asRecord(query);

  if (!hasOwn(data, 'search') || data.search === undefined) {
    return {};
  }

  if (typeof data.search !== 'string') {
    throw AppError.badRequest('Validation Error', [
      { field: 'search', message: 'Search must be a string' },
    ]);
  }

  const search = data.search.trim();
  return search === '' ? {} : { search };
}
