import { redirect } from "next/navigation";
import { getSession, segOf } from "@/lib/auth";

export default async function Page() {
  const s = await getSession();
  redirect(s ? "/" + segOf(s) : "/login");
}
