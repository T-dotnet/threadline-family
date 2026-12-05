import { readFileSync } from "node:fs";

const [email, password, displayName, accountType] = process.argv.slice(2);
if (!/^[a-z]+\.monitor@threadline\.com\.au$/.test(email ?? "")) throw new Error("Synthetic Monitor email required.");
if (!password || password.length < 16) throw new Error("A strong temporary password is required.");
if (!displayName || !["clinician", "family"].includes(accountType)) throw new Error("Display name and account type are required.");

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf("=");
      return [line.slice(0, split), line.slice(split + 1)];
    }),
);

const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/signup`, {
  method: "POST",
  headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password, data: { display_name: displayName, account_type: accountType } }),
});
const result = await response.json();
if (!response.ok) throw new Error(`${response.status}: ${result.msg ?? result.message ?? "signup failed"}`);
console.log(JSON.stringify({ id: result.user?.id, email, sessionPresent: Boolean(result.access_token) }));
