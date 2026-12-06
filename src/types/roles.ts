export type Role = 'attendee' | 'organizer';

export interface AuthUser {
  id: number;
  role: Role;
}
