# Kakao Auth Setup

Supabase project: `WhenWeMeet`

- Project ref: `bdiwvmbtkzhdmixqaltt`
- Supabase URL: `https://bdiwvmbtkzhdmixqaltt.supabase.co`
- Supabase Kakao callback URL: `https://bdiwvmbtkzhdmixqaltt.supabase.co/auth/v1/callback`
- Local app callback URL: `http://localhost:3000/auth/callback`

## Kakao Developers

1. Create a Kakao Developers app for `언제 만날래?`.
2. In the Kakao app settings, copy the REST API key.
3. Enable Kakao Login.
4. Enable and copy the Kakao Login Client Secret.
5. Add this redirect URI to Kakao Login:
   `https://bdiwvmbtkzhdmixqaltt.supabase.co/auth/v1/callback`
6. Enable consent items:
   - `profile_nickname`
   - `profile_image`
   - `account_email` only if available. If not available, enable "Allow users without an email" in Supabase.

## Supabase Dashboard

1. Open Authentication > Sign In / Providers > Kakao.
2. Turn Kakao on.
3. Client ID: Kakao REST API key.
4. Client Secret: Kakao Login Client Secret.
5. If `account_email` is not used, enable "Allow users without an email".
6. Add `http://localhost:3000/auth/callback` to the Auth redirect URL allow list for local development.
7. For production, set the Site URL to the deployed address and add `https://<deployed-host>/auth/callback` to the redirect URL allow list. The Kakao console redirect URI stays the Supabase callback URL.

## App Flow

- Login starts from `signInWithKakao()` in `src/lib/authStore.ts`.
- Kakao/Supabase redirects back to `/auth/callback`.
- `/auth/callback` exchanges the OAuth code for a Supabase session.
- The browser client uses the PKCE flow, so the callback receives a `code`.
- Only hosts log in. Participants are identified by a device token instead.

