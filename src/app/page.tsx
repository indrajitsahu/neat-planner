import { redirect } from "next/navigation";

// Keep ?ref=CODE so invite links still count after the redirect
export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const ref = (await searchParams).ref;
  redirect(typeof ref === "string" && /^[A-Za-z0-9]{4,16}$/.test(ref) ? `/today?ref=${ref}` : "/today");
}
