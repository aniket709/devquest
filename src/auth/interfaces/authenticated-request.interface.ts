import { Request } from 'express';

// export interface AuthenticatedRequest extends Request {
//   user: {
//     id: string;
//     email: string;
//     sessionId: string;
//   };
// }

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    email: string;
    role: 'USER' | 'ADMIN';
    sessionId: string;
  };
}