export interface AuthResponse {
  accessToken: string;
  manager: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
  };
}
