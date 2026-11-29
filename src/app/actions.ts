"use server";
// Server actions shared by client components.
import { signOut } from "@/auth";

export async function logout() {
  await signOut({ redirectTo: "/login" });
}
