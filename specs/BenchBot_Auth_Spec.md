# BenchBot Authentication Specification

## 1. Goals

*   Require user sign-in to generate reports.
*   Simple and secure authentication using a third-party service.
*   Easy to maintain and deploy on Vercel.

## 2. Authentication Provider

The application uses [Clerk](https://clerk.com/) for user authentication. Clerk provides a secure and easy-to-use authentication solution with features like email/password, social logins, and magic links.

## 3. Authentication Flow

1.  **Public Access**: The homepage and user guide are publicly accessible.
2.  **Sign-in**: Users can sign in using the Clerk-provided UI.
3.  **API Authentication**: When a user generates a report, the request is sent to a Next.js API route.
4.  **Session Verification**: The API route uses `getAuth()` from `@clerk/nextjs/server` to verify the user's session.
5.  **Authorization**: If the user has a valid session, the API route proceeds with the report generation. Otherwise, it returns a 401 Unauthorized error.

## 4. Security

*   **Session Management**: Clerk handles all session management, including token issuance, rotation, and expiration.
*   **Secure Cookies**: Clerk uses secure, HTTP-only cookies to store session information.
*   **No Sensitive Data**: The application does not store any sensitive user data, such as passwords.