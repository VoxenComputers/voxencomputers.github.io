import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { AccountData } from "./commerce";

const url = "https://sglbtrxofpefeqlofskj.supabase.co";
const publishableKey = "sb_publishable_7e_T6asRFbXXo7sPk5TiuA_kxg1NGAx";

export const callbackUrl = () => new URL("/?account=1", location.origin).href;

let client: Promise<SupabaseClient> | undefined;
export async function auth() {
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(url, publishableKey, { auth: { flowType: "pkce" } }),
  );
  return (await client).auth;
}

export async function deleteAccount() {
  const current = await auth();
  const { data, error } = await current.getSession();
  if (error || !data.session)
    throw new Error("Sign in again to delete your account.");
  const response = await fetch(url + "/functions/v1/delete-account", {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${data.session.access_token}`,
    },
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(
      result.error || "Account deletion failed. Please contact support.",
    );
  }
  await current.signOut({ scope: "local" });
}

export function browserAccount(user: User | null): AccountData {
  return {
    account: user
      ? {
          id: user.id,
          name:
            user.user_metadata.name ||
            user.user_metadata.full_name ||
            user.email ||
            "Voxen customer",
          email: user.email ?? "",
          phone: String(user.user_metadata.phone || user.phone || ""),
          city: String(user.user_metadata.city || ""),
          pincode: String(user.user_metadata.pincode || ""),
          createdAt: user.created_at,
          lastLoginAt: user.last_sign_in_at ?? "",
        }
      : null,
    orders: [],
  };
}

export async function updateBrowserProfile(input: {
  name: string;
  phone: string;
  city: string;
  pincode: string;
}) {
  const current = await auth();
  const { data, error } = await current.updateUser({
    data: {
      name: input.name,
      full_name: input.name,
      phone: input.phone,
      city: input.city,
      pincode: input.pincode,
    },
  });
  if (error) throw error;
  const sessionResult = await current.getSession();
  return {
    account: browserAccount(data.user),
    session: sessionResult.data.session,
  };
}

export async function googleEnabled() {
  const response = await fetch(url + "/auth/v1/settings", {
    headers: { apikey: publishableKey },
  });
  if (!response.ok)
    throw new Error("Could not check Google sign-in. Try again.");
  const settings = await response.json();
  return settings.external?.google === true;
}
